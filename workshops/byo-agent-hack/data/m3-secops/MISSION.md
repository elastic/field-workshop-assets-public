# M3 Are We Exposed?: "A new advisory just dropped. Find us in it."

**You are:** a security engineer at Quarrymoor Robotics, a mid-size maker of warehouse robots (HQ Pittsburgh, sites in Reno, Columbus and Rotterdam, cloud in AWS).

**The situation:**
A vendor just published a critical advisory, and it is all over security news.
Leadership wants to know in the next hour whether you are exposed and what you are doing about it.
Your inventory, ticket history and runbooks are in Elastic. The advisory is on the open web.

**Your private data (Elastic):**
- `secops-assets`: 250 hosts with environment, role, OS, owner team, internet exposure, criticality, last patch date and admin notes.
- `secops-software`: 1,165 installed-software records (host x package), real products with a `version` field you can range-query.
- `secops-incidents`: 350 past security tickets from the last 12 months, with descriptions and resolutions.
- `secops-runbooks`: 30 response runbooks with owners, status and last-reviewed dates.

**The public world (Exa):** new CVEs and vendor security advisories (NVD, CISA KEV, vendor PSIRT pages for Ivanti, Citrix NetScaler, Fortinet, Palo Alto, OpenSSL, OpenSSH, Apache, Atlassian, Jenkins, VMware and others), plus exploit write-ups and threat research.

**💰 The money question:** "A new advisory just dropped. Which of our hosts run affected versions, have we seen anything like it before, and what's our runbook?"

**Try asking Claude:**
1. Private: "Which internet-facing hosts run OpenSSL 3.0.x older than 3.0.14, and who owns them?"
2. Public: "What are the newest actively exploited vulnerabilities in VPN and edge appliances this month?"
3. Join: "Find the latest Ivanti Connect Secure advisory, tell me which of our gateways are in the affected range, and show any past incidents on them."

**Starter prompt:**
> Read DATA.md, then build me a small web app called "Are We Exposed?". I paste in an advisory (or a product name), it uses Exa to find the latest vendor advisory and the affected and fixed versions, then queries Elastic: a range query on `secops-software.version` for the affected hosts (joined to `secops-assets` for internet exposure, owner and last patch), a hybrid search over `secops-incidents` for anything similar we have seen, and over `secops-runbooks` for the right playbook. Show an exposure table (internet-facing prod first), a "seen before" list and the runbook, with links to the web sources. Run it on localhost:3000.

**Checkpoints:**
- **C1 (private search):** a version range query returns the right hosts (for example OpenSSL >= 3.0.0 and < 3.0.14), filterable by environment and internet exposure.
- **C2 (public meets private):** an Exa result for a real advisory (product + fixed version) drives the Elastic range query automatically.
- **C3 (the money question):** one screen answers it: affected hosts, past incidents on the same product family, the runbook, and next steps.

**Stretch goals:**
1. Flag stale responses: runbooks reviewed more than a year ago or still in draft, and expired risk acceptances in past incidents.
2. Severity score per host: CISA KEV status x internet-facing x criticality x days since last patch, sorted worst first.
3. "Patch laggards" view: which owner team has the most hosts in affected ranges across the last N advisories.

**What great looks like:** you paste an Ivanti, NetScaler or OpenSSL advisory and in seconds see the internet-facing gateways stuck on old firmware, the January incident on the same appliances whose upgrade never happened, and a warning that the matching runbook is two years old and still says "Pulse Secure". Every claim links to either a web source or an Elastic doc id.
