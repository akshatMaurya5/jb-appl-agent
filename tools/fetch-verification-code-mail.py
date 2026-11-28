#!/usr/bin/env python3
"""Find a fresh application verification code in the signed-in macOS Mail inbox.

Mail.app is the primary source. The caller supplies the exact submit timestamp;
messages older than that attempt, too old, future-dated, or not naming the target
company are never eligible. The Gmail MCP server is the caller's fallback after
this helper has polled for up to `--max-wait` seconds.

Why the AppleScript looks the way it does: reading `content of message` in
Mail.app costs ~1.4 s per message on a real account, so a naive "read the body of
the newest 20 messages" pass took ~28 s and blew the 15 s subprocess timeout on
every poll — the OTP tier therefore never returned a code and every email-verified
application ended as `unconfirmed-submission`. The pass below reads cheap
metadata (subject/sender/date, ~0.07 s per message) for a wider window first, and
fetches a body only when the subject or sender actually looks like a code mail.
A bounded unfiltered pass runs only when nothing matched, so a verification mail
with an unusual subject is still found.
"""
import argparse
import json
import re
import subprocess
import sys
import time
from datetime import datetime
from html import unescape


# Subject/sender words that mark a message as worth reading in full. Kept
# deliberately broad: a false positive costs one body read (~1.4 s), a false
# negative costs the whole verification.
KEYWORDS = [
    'verification', 'verify', 'code', 'passcode', 'otp', 'one-time',
    'onetime', 'confirm', 'security', 'applicant', 'application',
]

APPLESCRIPT = r'''
on run argv
  set scanCount to (item 1 of argv) as integer
  set fallbackCount to (item 2 of argv) as integer
  set keywords to my splitText(item 3 of argv, ",")
  tell application "Mail"
    check for new mail
    set allMailBoxes to {}
    repeat with acct in accounts
      try
        set end of allMailBoxes to (first mailbox of acct whose name is "All Mail")
      end try
    end repeat

    -- Pass 1: the inbox, cheap subject scan, body only for a likely code mail.
    -- This is the common case and costs ~2 s instead of ~12 s.
    set out to my scanMessages(inbox, "inbox", scanCount, keywords, true)
    if out is not "" then return out

    -- Pass 2: All Mail. Only reached when the inbox held no candidate, which is
    -- what a server-side rule (or a read-then-archived message) looks like.
    repeat with mb in allMailBoxes
      set out to out & my scanMessages(mb, "allmail", scanCount, keywords, true)
    end repeat
    if out is not "" then return out

    -- Pass 3: nothing looked like a code mail by subject. Read bodies anyway,
    -- bounded, so an oddly-subjected verification mail is still found.
    set out to my scanMessages(inbox, "inbox", fallbackCount, keywords, false)
    if out is not "" then return out
    repeat with mb in allMailBoxes
      set out to out & my scanMessages(mb, "allmail", fallbackCount, keywords, false)
    end repeat

    return out
  end tell
end run

on scanMessages(mb, src, n, keywords, filtered)
  set out to ""
  tell application "Mail"
    repeat with i from 1 to n
      try
        set m to message i of mb
        -- Subject and date only: `sender of` costs about as much as a body
        -- read and is fetched below, for the handful of messages that matter.
        set s to (subject of m)
        set hit to (not filtered)
        if filtered then
          ignoring case
            repeat with k in keywords
              if s contains k then
                set hit to true
                exit repeat
              end if
            end repeat
          end ignoring
        end if
        if hit then
          set snd to (sender of m)
          set d to (date received of m as «class isot» as string)
          set c to (content of m)
          set out to out & src & "<|||>" & s & "<|||>" & snd & "<|||>" & d & "<|||>" & c & "<===MSG===>"
        end if
      end try
    end repeat
  end tell
  return out
end scanMessages

on splitText(t, delim)
  set oldDelims to AppleScript's text item delimiters
  set AppleScript's text item delimiters to delim
  set parts to text items of t
  set AppleScript's text item delimiters to oldDelims
  return parts
end splitText
'''


def extract_code(subject, body):
    text = re.sub(r'\s+', ' ', f'{subject} {body}')
    if not re.search(r'verification|security\s+code|one.time|passcode|application\s+code|confirm.{0,30}application', text, re.I):
        return None
    patterns = (
        r'(?:security\s+code\s+field|verification\s+code\s+field)[^:]{0,80}:\s*([A-Za-z0-9]{4,10})\b',
        r'(?:verification|security|confirmation|one.time|login)\s+(?:verification\s+)?code\s*(?:is|:|-)?\s*([A-Za-z0-9]{4,10})\b',
        r'(?:passcode|pin)\s*(?:is|:|-)?\s*([A-Za-z0-9]{4,10})\b',
        r'(?:verification|security|confirmation|one.time|login)\s+(?:verification\s+)?code\s*(?:is|:|-)?\s*([0-9]{4,8})\b',
        r'(?:passcode|pin)\s*(?:is|:|-)?\s*([0-9]{4,8})\b',
        r'enter\s+(?:the\s+)?code\s+([0-9]{4,8})\b',
        r'\b([0-9]{6})\b',
    )
    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            code = match.group(1)
            if len(code) == 4 and code.startswith('202'):
                continue
            return code
    return None


def normalized_company(value):
    value = re.sub(r'[^a-z0-9]+', ' ', str(value or '').lower()).strip()
    value = re.sub(r'\b(incorporated|inc|limited|ltd|llc|corp|corporation|plc)\b', ' ', value)
    return re.sub(r'\s+', ' ', value).strip()


def read_mail_messages(scan_count=30, fallback_count=8, timeout_seconds=90):
    result = subprocess.run(
        ['osascript', '-e', APPLESCRIPT, str(scan_count), str(fallback_count), ','.join(KEYWORDS)],
        capture_output=True, text=True, timeout=timeout_seconds, check=False,
    )
    if result.returncode:
        detail = (result.stderr or 'Mail.app returned an error').strip().splitlines()[-1]
        raise RuntimeError(detail[:240])
    messages = []
    for item in result.stdout.strip().split("<===MSG===>"):
        if not item.strip():
            continue
        parts = item.split("<|||>")
        if len(parts) >= 5:
            source, subj, sender, date_str, body = parts[0], parts[1], parts[2], parts[3], parts[4]
            try:
                epoch = datetime.fromisoformat(date_str).timestamp()
            except Exception:
                epoch = time.time()
            messages.append({
                'source': source,
                'subject': subj,
                'sender': sender,
                'received_epoch': epoch,
                'body': body[:16000]
            })
    return messages


def find_code(messages, since_epoch, max_age_seconds, company):
    company_key = normalized_company(company)
    for message in messages:
        try:
            received = float(message.get('received_epoch'))
        except (TypeError, ValueError):
            continue
        age = time.time() - received
        if received < since_epoch or age < 0 or age > max_age_seconds:
            continue
        subject = str(message.get('subject') or '')
        body = unescape(re.sub(r'<[^>]+>', ' ', str(message.get('body') or '')))
        searchable = re.sub(r'[^a-z0-9]+', ' ', f'{subject} {body}'.lower())
        if company_key and company_key != 'custom' and f' {company_key} ' not in f' {searchable} ':
            continue
        code = extract_code(subject, body)
        if code:
            return {
                'code': code,
                'subject': subject,
                'from': str(message.get('sender') or ''),
                'received_epoch': received,
                'source': 'macos-mail',
            }
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--since-epoch', type=float, required=True)
    parser.add_argument('--max-wait', type=float, default=120)
    parser.add_argument('--interval', type=float, default=10)
    parser.add_argument('--max-age-seconds', type=float, default=300)
    parser.add_argument('--company', default='')
    parser.add_argument('--scan-count', type=int, default=30,
                        help='messages whose cheap metadata is scanned per mailbox')
    parser.add_argument('--fallback-count', type=int, default=8,
                        help='bodies read per mailbox when no subject/sender matched')
    parser.add_argument('--osascript-timeout', type=float, default=90)
    args = parser.parse_args()

    deadline = time.monotonic() + args.max_wait
    last_error = None
    while True:
        try:
            code = find_code(
                read_mail_messages(args.scan_count, args.fallback_count, args.osascript_timeout),
                args.since_epoch, args.max_age_seconds, args.company,
            )
            if code:
                if args.json:
                    print(json.dumps(code))
                else:
                    print(f"CODE:{code['code']}")
                return 0
            last_error = None
        except Exception as exc:
            last_error = str(exc)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            break
        time.sleep(min(args.interval, remaining))

    if last_error:
        print(f'Desktop Mail lookup ended without a fresh code: {last_error}', file=sys.stderr)
    else:
        print('No fresh company-matched verification code found in Mail.app before timeout.', file=sys.stderr)
    return 2


if __name__ == '__main__':
    raise SystemExit(main())
