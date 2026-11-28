import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const jsonPath = path.resolve(__dirname, 'data/inventory.json');
const htmlPath = path.resolve(__dirname, 'data/inventory.html');

if (!fs.existsSync(jsonPath)) {
  console.error('Error: inventory.json not found!');
  process.exit(1);
}

const allItems = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
// Filter only verified emails
const items = allItems.filter(i => i.hasEmail && i.email && !i.email.includes('email_not_unlocked'));

// Group by company
const companyMap = new Map();
for (const item of items) {
  const comp = item.company ? item.company.trim() : 'Unknown';
  if (!companyMap.has(comp)) {
    companyMap.set(comp, []);
  }
  companyMap.get(comp).push(item);
}

// Sort companies by count descending
const sortedCompanies = [...companyMap.entries()]
  .map(([name, contacts]) => ({
    name,
    count: contacts.length,
    contacts: contacts.sort((a, b) => a.name.localeCompare(b.name))
  }))
  .sort((a, b) => b.count - a.count);

const totalVerified = items.length;
const totalCompanies = sortedCompanies.length;
const topCompany = sortedCompanies[0]?.name || 'N/A';

// Generate HTML
const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Recruiter Email Inventory (${totalVerified} Verified Contacts)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #3b82f6;
      --accent-glow: rgba(59, 130, 246, 0.15);
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --text-dim: #6b7280;
      --success: #10b981;
      --success-bg: rgba(16, 185, 129, 0.1);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: var(--bg);
      color: var(--text-main);
      line-height: 1.5;
      padding: 32px 24px;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
    }

    header {
      margin-bottom: 32px;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(59, 130, 246, 0.12);
      border: 1px solid rgba(59, 130, 246, 0.3);
      color: #60a5fa;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 12px;
    }

    h1 {
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin-bottom: 8px;
    }

    .subtitle {
      color: var(--text-muted);
      font-size: 15px;
    }

    /* Stats Grid */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }

    .stat-card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 20px;
    }

    .stat-val {
      font-size: 30px;
      font-weight: 700;
      color: #fff;
      font-feature-settings: "tnum";
    }

    .stat-label {
      font-size: 13px;
      color: var(--text-muted);
      margin-top: 4px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    /* Search & Filter Bar */
    .controls {
      display: flex;
      gap: 12px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }

    .search-input {
      flex: 1;
      min-width: 280px;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 12px 16px;
      color: #fff;
      font-size: 15px;
      outline: none;
      transition: all 0.2s;
    }

    .search-input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-glow);
    }

    /* Company Quick Pills */
    .pills-container {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 32px;
      max-height: 120px;
      overflow-y: auto;
      padding: 12px;
      background: rgba(17, 24, 39, 0.6);
      border-radius: 10px;
      border: 1px solid var(--card-border);
    }

    .pill {
      background: #1f2937;
      color: #d1d5db;
      padding: 5px 12px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.15s;
      border: 1px solid transparent;
    }

    .pill:hover {
      background: var(--accent);
      color: #fff;
      transform: translateY(-1px);
    }

    .pill-count {
      background: rgba(255, 255, 255, 0.15);
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 11px;
      margin-left: 4px;
    }

    /* Company Section */
    .company-section {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      margin-bottom: 20px;
      overflow: hidden;
    }

    .company-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      background: rgba(31, 41, 55, 0.5);
      border-bottom: 1px solid var(--card-border);
    }

    .company-title {
      font-size: 18px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .company-badge {
      background: var(--accent-glow);
      color: #60a5fa;
      border: 1px solid rgba(59, 130, 246, 0.3);
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 600;
    }

    /* Contacts Table */
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }

    th {
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-dim);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-bottom: 1px solid var(--card-border);
      background: rgba(17, 24, 39, 0.4);
    }

    td {
      padding: 12px 16px;
      font-size: 14px;
      border-bottom: 1px solid rgba(31, 41, 55, 0.6);
      vertical-align: middle;
    }

    tr:last-child td { border-bottom: none; }
    tr:hover td { background: rgba(59, 130, 246, 0.04); }

    .recruiter-name {
      font-weight: 600;
      color: #fff;
    }

    .recruiter-title {
      color: var(--text-muted);
      font-size: 13px;
    }

    .recruiter-email {
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: #93c5fd;
      background: rgba(59, 130, 246, 0.1);
      padding: 4px 8px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      border: 1px solid rgba(59, 130, 246, 0.2);
      transition: all 0.2s;
    }

    .recruiter-email:hover {
      background: rgba(59, 130, 246, 0.25);
      border-color: #60a5fa;
    }

    .location-tag {
      color: var(--text-dim);
      font-size: 13px;
    }

    .link-btn {
      color: #60a5fa;
      text-decoration: none;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: color 0.15s;
    }

    .link-btn:hover { color: #93c5fd; text-decoration: underline; }

    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #10b981;
      color: #fff;
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      opacity: 0;
      transform: translateY(10px);
      transition: all 0.25s;
      pointer-events: none;
      box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
      z-index: 100;
    }

    .toast.show {
      opacity: 1;
      transform: translateY(0);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="badge">
        <svg width="12" height="12" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path></svg>
        career-ops outreach intelligence
      </div>
      <h1>Recruiter Verified Email Inventory</h1>
      <p class="subtitle">Complete local directory of verified recruiters grouped by target companies in descending order of count.</p>
    </header>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-val">${totalVerified}</div>
        <div class="stat-label">Verified Recruiter Emails</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${totalCompanies}</div>
        <div class="stat-label">Target Tech Companies</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${topCompany} (${sortedCompanies[0]?.count})</div>
        <div class="stat-label">Largest Recruiter Cluster</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${sortedCompanies.filter(c => c.count >= 10).length}</div>
        <div class="stat-label">Companies with 10+ Recruiters</div>
      </div>
    </div>

    <!-- Quick Filter Pills -->
    <div class="pills-container">
      ${sortedCompanies.map(c => `
        <a href="#comp-${c.name.replace(/[^a-zA-Z0-9]/g, '_')}" class="pill">
          ${c.name} <span class="pill-count">${c.count}</span>
        </a>
      `).join('')}
    </div>

    <!-- Live Search -->
    <div class="controls">
      <input type="text" id="searchInput" class="search-input" placeholder="🔍 Search by recruiter name, title, company, email, or location (e.g. Dublin, Machine Learning, Meta)..." autofocus>
    </div>

    <!-- Companies List -->
    <div id="companyList">
      ${sortedCompanies.map(c => `
        <div class="company-section" id="comp-${c.name.replace(/[^a-zA-Z0-9]/g, '_')}" data-company="${c.name.toLowerCase()}">
          <div class="company-header">
            <div class="company-title">
              <span>${c.name}</span>
              <span class="company-badge">${c.count} verified contact${c.count > 1 ? 's' : ''}</span>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 25%;">Recruiter</th>
                <th style="width: 30%;">Title</th>
                <th style="width: 25%;">Verified Email</th>
                <th style="width: 15%;">Location</th>
                <th style="width: 5%;">Profile</th>
              </tr>
            </thead>
            <tbody>
              ${c.contacts.map(contact => `
                <tr class="contact-row" data-search="${(contact.name + ' ' + contact.title + ' ' + c.name + ' ' + contact.email + ' ' + contact.location).toLowerCase()}">
                  <td>
                    <div class="recruiter-name">${contact.name}</div>
                  </td>
                  <td>
                    <div class="recruiter-title">${contact.title || 'Recruiter'}</div>
                  </td>
                  <td>
                    <span class="recruiter-email" onclick="copyEmail('${contact.email}')" title="Click to copy email">
                      ${contact.email}
                      <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                    </span>
                  </td>
                  <td>
                    <span class="location-tag">${contact.location || 'N/A'}</span>
                  </td>
                  <td>
                    ${contact.linkedin ? `<a href="${contact.linkedin}" target="_blank" class="link-btn" title="View LinkedIn">LinkedIn ↗</a>` : '<span style="color:#4b5563;">—</span>'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `).join('')}
    </div>
  </div>

  <div id="toast" class="toast">Email copied to clipboard!</div>

  <script>
    function copyEmail(email) {
      navigator.clipboard.writeText(email).then(() => {
        const toast = document.getElementById('toast');
        toast.innerText = 'Copied ' + email + ' to clipboard!';
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2200);
      });
    }

    const searchInput = document.getElementById('searchInput');
    const rows = document.querySelectorAll('.contact-row');
    const sections = document.querySelectorAll('.company-section');

    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      
      sections.forEach(sec => {
        let secHasVisible = false;
        const secRows = sec.querySelectorAll('.contact-row');
        
        secRows.forEach(r => {
          const match = !q || r.dataset.search.includes(q);
          r.style.display = match ? '' : 'none';
          if (match) secHasVisible = true;
        });

        sec.style.display = secHasVisible ? '' : 'none';
      });
    });
  </script>
</body>
</html>`;

fs.writeFileSync(htmlPath, html, 'utf8');
console.log(`✔ Generated: ${htmlPath}`);

// Open in browser
try {
  execSync(`open "${htmlPath}"`);
  console.log('✔ Opened in default browser!');
} catch (e) {
  console.log(`Could not auto-open. You can open manually: file://${htmlPath}`);
}
