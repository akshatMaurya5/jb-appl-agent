// @ts-check
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { config } from '../config.mjs';

/**
 * Send or draft outreach email via macOS Mail.app
 * @param {Object} params
 * @param {string} params.to - recipient email address
 * @param {string} params.subject - email subject line
 * @param {string} params.body - email plain text body
 * @param {string} [params.resumePath] - path to resume PDF
 * @param {Object} [options]
 * @param {boolean} [options.dryRun] - preview without touching Mail.app
 * @param {boolean} [options.draftOnly] - create visible draft in Mail.app instead of sending
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export async function sendMail({ to, subject, body, resumePath }, options = {}) {
  const resume = resumePath || config.candidate.resumePath;

  if (options.dryRun) {
    return {
      success: true,
      message: `[DRY-RUN] Would send to: ${to} (Attachment: ${resume})`
    };
  }

  if (!existsSync(resume)) {
    throw new Error(`Resume PDF not found at path: ${resume}`);
  }

  const escapedSubject = subject.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const escapedBody = body.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const action = options.draftOnly ? '' : 'send newMessage';
  const isVisible = options.draftOnly ? 'true' : 'false';

  const appleScript = `
with timeout of 25 seconds
	set targetEmail to "${to}"
	set subjectText to "${escapedSubject}"
	set bodyText to "${escapedBody}"
	set attachmentPath to POSIX file "${resume}"

	tell application "Mail"
		set newMessage to make new outgoing message with properties {subject:subjectText, content:bodyText & return & return, visible:${isVisible}}
		tell newMessage
			make new to recipient at end of to recipients with properties {address:targetEmail}
			try
				make new attachment with properties {file name:attachmentPath} at after the last paragraph
			end try
		end tell
		${action}
	end tell
end timeout
`;

  try {
    execSync('osascript', { input: appleScript, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000 });
    return {
      success: true,
      message: options.draftOnly ? `Draft created in Mail.app for ${to}` : `Delivered to ${to}`
    };
  } catch (err) {
    const errorMsg = err.stderr ? err.stderr.toString().trim() : err.message;
    throw new Error(`Mail.app execution error for ${to}: ${errorMsg}`);
  }
}
