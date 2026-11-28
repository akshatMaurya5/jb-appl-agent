import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';
import { chromium } from 'playwright';

const HEADLESS = process.argv.includes('--headless');
const TARGET_URL = 'https://job-boards.greenhouse.io/canonical/jobs/1747487';

let candidateConfig = {};
const profilePath = resolve(process.cwd(), 'config/profile.yml');
if (existsSync(profilePath)) {
  try {
    candidateConfig = loadYaml(readFileSync(profilePath, 'utf8')) || {};
  } catch (err) {
    console.warn('Could not parse config/profile.yml:', err.message);
  }
}
const c = candidateConfig.candidate || {};

const RESUME_PATH = c.resume_path || '/Users/akshatmaurya/Desktop/Akshat_Maurya_CV.pdf';

const PROFILE = {
  firstName: c.full_name ? c.full_name.split(' ')[0] : 'Akshat',
  lastName: c.full_name ? c.full_name.split(' ').slice(1).join(' ') : 'Maurya',
  email: c.email || 'mauryaakshat5@gmail.com',
  phone: (c.phone || '7889021799').replace(/[^0-9]/g, '').slice(-10),
  timezone: 'Asia/Kolkata (IST, UTC+5:30)',
  website: c.github ? (c.github.startsWith('http') ? c.github : `https://${c.github}`) : 'https://github.com/akshatMaurya5',
  linkedin: c.linkedin ? (c.linkedin.startsWith('http') ? c.linkedin : `https://${c.linkedin}`) : 'https://linkedin.com/in/akshatMaurya5',
  degreeResult: 'Bachelor of Technology (B.Tech) in Electronics and Communication Engineering from Dr. B.R. Ambedkar National Institute of Technology, Jalandhar (NIT Jalandhar, India), graduated in 2024. Result: First Class with Distinction on a 10-point CGPA grading scale (Grading system: 10-point CGPA, where First Class is awarded for 6.50/10.00 and above).',
  sreExp: 'At Visa, I engineered and maintained mission-critical notification and telemetry infrastructure processing over 200M+ transactions/day across active-active data centers with strict sub-second SLAs. My SRE responsibilities focused on high availability, failure isolation, and latency optimization: Cross-Datacenter Offline Resiliency with Kafka retry pipelines sustaining 99.9% delivery through regional degradations; Resilience4j in-memory circuit-breaker buffers at 200+ TPS; in-house JVM bytecode profiler migrated to OpenHFT Chronicle Queue (~1M events/sec write throughput via off-heap memory-mapped files); and automated observability reducing MTTR by 70%.',
  iacExp: 'I have hands-on experience provisioning and automating production infrastructure using declarative IaC and GitOps workflows: Terraform for modular AWS cloud infrastructure (S3, compute, networking, IAM with remote state locking); Kubernetes manifests (Deployments, Services, ConfigMaps, Ingress, resource quotas) for containerized microservices; automated CI/CD pipelines via GitHub Actions and GitLab CI for testing and container image builds; and Docker Compose/systemd for reproducible host environments.',
  homelab: 'I run a dedicated self-hosted Linux homelab (Ubuntu Server LTS) on my local network for systems benchmarking and distributed experiments: Docker and Docker Compose managing containerized workloads; Prometheus and Grafana collecting metrics via node-exporter, cAdvisor, and OpenTelemetry; a local multi-node Apache Kafka cluster (with KRaft) and Redis for testing event streaming and consumer failover; Pi-hole for local DNS filtering behind an Nginx reverse proxy; and systemd timers executing automated encrypted backups.',
  slowLinux: 'When diagnosing a sluggish Linux system, I immediately check system load averages and CPU state breakdowns using uptime and top (or vmstat 1): (1) Compare 1, 5, and 15-minute load averages against physical core count (nproc) to see if processes are queuing for CPU or blocked on I/O; (2) Check %us, %sy, and critically %wa (I/O wait) in top or vmstat 1 to determine if storage is saturated; (3) Check free -m and vmstat swap columns (si/so) for memory exhaustion and active swap thrashing; (4) If %wa is elevated, inspect iostat -xz 1 for disk %util and await service times; (5) Run dmesg -T | tail -n 50 for OOM killer invocations or kernel errors.',
  highSchoolRationale: 'Admission to the National Institute of Technology (NIT) Jalandhar (an Institute of National Importance in India) is determined by the nationwide Joint Entrance Examination (JEE Mains), competitive across over 1.2 million candidates annually. Securing admission into the B.Tech program required scoring in the top percentile nationwide, with top scores in Mathematics and Physics. Throughout my CBSE examinations, I achieved distinction in Mathematics, Physics, and language subjects. This foundation carried directly into competitive programming, where I am recognized as a LeetCode Knight (top ~5% globally with a 1980+ contest rating and 1,600+ algorithmic problems solved) and a Codeforces Specialist (1500+ rating).'
};

async function selectReactSelect(page, inputId, targetText) {
  try {
    const escapedId = inputId.replace(/\[/g, '\\[').replace(/\]/g, '\\]');
    const input = page.locator(`#${escapedId}`);
    if (await input.count() === 0) {
      console.warn(`  [Select] Input #${inputId} not found on page.`);
      return false;
    }
    const container = input.locator('xpath=ancestor::*[contains(@class, "select__control")]');
    const toggleBtn = container.locator('button[aria-label="Toggle flyout"]');
    if (await toggleBtn.isVisible()) {
      await toggleBtn.click();
    } else {
      await input.click();
    }
    await page.waitForTimeout(200);

    // Try typing the targetText to filter
    await input.type(targetText, { delay: 30 });
    await page.waitForTimeout(300);

    // Find option matching targetText exactly or starting with targetText
    const escapedTarget = targetText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let option = page.locator('[class*="select__option"], [id*="-option-"]').filter({ hasText: new RegExp('^' + escapedTarget + '$', 'i') }).first();
    if (await option.isVisible({ timeout: 1000 }).catch(() => false)) {
      await option.click();
      console.log(`  ✔ Selected: ${inputId} -> "${targetText}"`);
      return true;
    }

    option = page.locator('[class*="select__option"], [id*="-option-"]').filter({ hasText: new RegExp(escapedTarget, 'i') }).first();
    if (await option.isVisible({ timeout: 1000 }).catch(() => false)) {
      const txt = await option.innerText();
      await option.click();
      console.log(`  ✔ Selected (substring): ${inputId} -> "${txt}"`);
      return true;
    }

    // Fallback: press Enter
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const selectedText = await container.innerText();
    console.log(`  ✔ Selected (Enter fallback): ${inputId} -> "${selectedText.replace(/\n/g, ' ')}"`);
    return true;
  } catch (err) {
    console.error(`  ✖ Failed to select ${inputId} -> ${targetText}:`, err.message);
    return false;
  }
}

async function fillForm() {
  console.log(`Launching browser (headless: ${HEADLESS})...`);
  const browser = await chromium.launch({
    headless: HEADLESS,
    args: ['--start-maximized']
  });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();

  console.log(`Navigating to ${TARGET_URL}...`);
  await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1000);

  console.log('Filling basic candidate details...');
  await page.locator('#first_name').fill(PROFILE.firstName);
  await page.locator('#last_name').fill(PROFILE.lastName);
  await page.locator('#email').fill(PROFILE.email);
  await page.locator('#phone').fill(PROFILE.phone);

  // Resume upload
  console.log('Attaching resume...');
  try {
    const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null);
    const attachBtn = page.locator('button:has-text("Attach")').first();
    if (await attachBtn.isVisible()) {
      await attachBtn.click();
      const fileChooser = await fileChooserPromise;
      if (fileChooser) {
        await fileChooser.setFiles(RESUME_PATH);
        console.log('  ✔ Resume uploaded via file chooser.');
      } else {
        await page.locator('input#resume').setInputFiles(RESUME_PATH);
        console.log('  ✔ Resume uploaded via input#resume.');
      }
    } else {
      await page.locator('input#resume').setInputFiles(RESUME_PATH);
      console.log('  ✔ Resume uploaded directly via setInputFiles.');
    }
  } catch (err) {
    console.error('  ✖ Resume upload failed:', err.message);
  }
  await page.waitForTimeout(1000);

  // Education fields (optional / standard Greenhouse)
  // Handled cleanly via Canonical specific question_37316547

  // Canonical specific questions: textareas and inputs
  console.log('Filling written response textareas...');
  await page.locator('#question_39200664').fill(PROFILE.sreExp);
  await page.locator('#question_39200665').fill(PROFILE.iacExp);
  await page.locator('#question_27239484').fill(PROFILE.homelab);
  await page.locator('#question_39200666').fill(PROFILE.slowLinux);
  await page.locator('#question_40804387').fill(PROFILE.highSchoolRationale);
  await page.locator('#question_37316547').fill(PROFILE.degreeResult);

  // Region / Timezone, Website, LinkedIn
  console.log('Filling single-line inputs...');
  await page.locator('#question_19205320').fill(PROFILE.timezone);
  if (await page.locator('#question_37401296').count() > 0) {
    await page.locator('#question_37401296').fill(PROFILE.website);
  }
  if (await page.locator('#question_37401297').count() > 0) {
    await page.locator('#question_37401297').fill(PROFILE.linkedin);
  }

  // React Select dropdowns
  console.log('Selecting dropdown options...');
  await selectReactSelect(page, 'question_42869005', 'Yes'); // Agree to use own words
  await selectReactSelect(page, 'question_37336217', 'Top 5% at school'); // High school Math
  await selectReactSelect(page, 'question_37356940', 'Top 10% at school'); // High school Native language
  await selectReactSelect(page, 'question_37376492', 'Yes'); // Travel 2-4 times/year
  await selectReactSelect(page, 'question_41823583', 'India'); // Country currently work
  await selectReactSelect(page, 'question_37439850', 'Acknowledge/Confirm'); // Privacy notice
  await selectReactSelect(page, 'question_55251283', '1'); // Companies since graduation
  await selectReactSelect(page, 'question_55390632', 'Male'); // Gender identity
  await selectReactSelect(page, 'question_65123587[]', 'Indian'); // Nationality
  await selectReactSelect(page, 'question_65123602', 'Asian'); // Race or ethnicity

  // Voluntary EEO dropdowns if present
  console.log('Selecting voluntary demographic fields...');
  if (await page.locator('#gender').count() > 0) {
    await selectReactSelect(page, 'gender', 'Male');
  }
  if (await page.locator('#hispanic_ethnicity').count() > 0) {
    await selectReactSelect(page, 'hispanic_ethnicity', 'No');
  }
  if (await page.locator('#veteran_status').count() > 0) {
    await selectReactSelect(page, 'veteran_status', 'I am not a protected veteran');
  }
  if (await page.locator('#disability_status').count() > 0) {
    await selectReactSelect(page, 'disability_status', 'No, I do not have a disability');
  }

  console.log('\n--- VERIFICATION OF FILLED FIELDS ---');
  const summary = await page.evaluate(() => {
    const list = [];
    document.querySelectorAll('input, textarea').forEach(el => {
      if (el.type === 'hidden') return;
      const id = el.id || el.name;
      const val = el.value;
      if (id && val) {
        list.push({ id, val: val.length > 60 ? val.slice(0, 57) + '...' : val });
      }
    });
    return list;
  });
  console.log(JSON.stringify(summary, null, 2));

  // Check if resume is attached
  const resumeStatus = await page.evaluate(() => {
    return document.body.innerText.includes('Akshat_Maurya_CV.pdf');
  });
  console.log(`Resume attached: ${resumeStatus ? '✔ YES (Akshat_Maurya_CV.pdf)' : '✖ NO'}`);

  console.log('\n✔ Canonical application form is fully prefilled and ready for user review!');
  console.log('DO NOT SUBMIT AUTOMATICALLY: The browser window is left open on screen for manual review.');

  if (!HEADLESS) {
    // Keep browser open indefinitely
    await new Promise(() => {});
  } else {
    await browser.close();
  }
}

fillForm().catch(err => {
  console.error('Fatal error filling form:', err);
  process.exit(1);
});
