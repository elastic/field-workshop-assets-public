# M3 secops data: Quarrymoor Robotics security inventory

Quarrymoor Robotics is a fictional mid-size maker of warehouse robots (AMRs): HQ datacenter in Pittsburgh,
fulfillment and test sites in Reno NV, Columbus OH and Rotterdam NL, cloud in AWS us-east-1 and eu-west-1.
The software is real (real products, real version strings), so live advisories from the web (vendor PSIRT
pages, NVD, CISA KEV) can be matched against it. Hosts, teams, incidents and runbooks are fictional.

## Indices

| Index | Docs | What it is |
|---|---|---|
| `secops-assets` | 250 | One doc per host: environment, role, OS, owner team, internet exposure, criticality, last patch, admin notes |
| `secops-software` | 1,166 | One doc per host x installed package, with a `version` field you can range-query |
| `secops-incidents` | 350 | Security tickets from the last 12 months (denser in the last 2 weeks: 40 opened since Oct 18) |
| `secops-runbooks` | 30 | Response runbooks with owner, status and last-reviewed date |

Total: 1,796 docs, about 1.2 MB.

## Key fields

**secops-assets**
- `id` (keyword, `HST-0001`), `hostname` (keyword, for example `web-prd-use1-03`), `fqdn` (keyword)
- Filters (keyword): `environment` (prod, staging, dev, corp), `role`, `os`, `os_version`, `owner_team`,
  `location`, `site` (use1, euw1, pit, reno, cmh, rtm), `criticality` (critical, high, medium, low), `business_service`
- `internet_facing` (boolean), `ip_address` and `public_ip` (ip; public IPs use documentation ranges)
- Dates: `last_patched`, `last_seen`
- `notes` (text) copied to **`notes_semantic`** (semantic_text): short admin notes, which is where the "why it isn't patched" context lives

**secops-software**
- `id` (keyword, `SW-00001`), `host_id` and `hostname` (keyword, join to assets)
- `vendor`, `product` (keyword, exact names below), `install_path`, `package_source` (os-package, tarball, bundled-jar, omnibus, installer, msi, os, appliance-firmware)
- **`version` (type `version`)**: normalized and sortable, so range queries follow semver ordering
- `version_raw` (keyword): the vendor's own string (`9.6p1`, `22.7R2.3`, `13.1-49.13`)
- Copied from the host for easy filtering: `environment`, `owner_team`, `internet_facing`
- Date: `detected_at` (last inventory scan)
- No semantic field. This index is for exact and range queries.

**secops-incidents**
- `id` (keyword, `INC-2026-0072`), `title` (text plus `title.keyword`)
- Filters (keyword): `category`, `severity`, `status` (open, in_progress, resolved, closed, risk_accepted), `assigned_team`, `detection_source`
- Arrays (keyword): `affected_hosts`, `affected_host_ids`, `affected_products` (same names as `secops-software.product`), `cve_ids` (real CVE IDs), `related_runbook_ids`, `related_incident_ids`
- Dates: `opened_at`, `closed_at` (missing while open)
- `description` copied to **`description_semantic`**, `resolution` copied to **`resolution_semantic`**

**secops-runbooks**
- `id` (keyword, `RB-001`), `title` (text plus `title.keyword`), `summary` (text)
- Filters (keyword): `applies_to` (array of product names or categories, `all` for generic), `category`, `owner_team`, `status` (published, draft), `version`
- Date: `last_reviewed`. `review_interval_days` (integer)
- `steps` copied to **`steps_semantic`**: the procedure text

## Join keys

- `secops-software.host_id` = `secops-assets.id` (also `hostname` = `hostname`)
- `secops-incidents.affected_host_ids[]` = `secops-assets.id`. `affected_hosts[]` = `hostname`
- `secops-incidents.affected_products[]` = `secops-software.product`
- `secops-incidents.related_runbook_ids[]` = `secops-runbooks.id`. `related_incident_ids[]` = `secops-incidents.id`
- `secops-runbooks.applies_to[]` contains `secops-software.product` values (plus a few older or generic names; see stories)

## Products and version ranges (`product`: oldest -> newest `version_raw`)

OS-level: OpenSSL 1.0.2k -> 3.5.1 (200 hosts), OpenSSH 7.4p1 -> 10.0p1, glibc 2.17 -> 2.41, sudo 1.8.21p2 -> 1.9.17p1, curl 7.29.0 -> 8.14.1, Python 3.6.9 -> 3.13.2, Node.js 14.21.3 -> 22.14.0, OpenJDK 1.8.0_292 -> 21.0.6.
Web and app: nginx 1.22.1 -> 1.28.0, Apache HTTP Server 2.4.41 -> 2.4.63, Apache Tomcat 8.5.78 -> 10.1.19, Apache Log4j 1.2.17 -> 2.24.3, Spring Framework 5.2.9 -> 6.1.5.
DevTools: Jenkins 2.426.2 / 2.452.4 / 2.492.3, GitLab 16.11.6 / 17.8.2, Confluence Data Center 7.19.16 / 8.9.3, Jira Software Data Center 8.20.30 / 9.12.8.
Data: PostgreSQL 11.22 -> 16.6, MySQL 8.0.28 -> 8.4.3, Redis 7.0.15 -> 7.4.2, Elasticsearch 7.17.26 -> 8.17.2.
Platform: kubelet 1.27.3 -> 1.32.2, containerd 1.7.13 -> 2.0.2, Docker Engine 20.10.21 -> 28.0.1, VMware ESXi 6.7 U3 -> 8.0 U3e, VMware vCenter Server 7.0 U3o / 8.0 U2b.
Windows: Windows Server 10.0.14393.5921 -> 10.0.20348.3207 (2016, 2019, 2022 builds), Microsoft Exchange Server 15.2.1258.32 -> 15.2.1748.10, Google Chrome 122.0.6261.112 -> 134.0.6998.89.
Edge appliances: Ivanti Connect Secure 9.1R18.2 / 22.7R2.3, NetScaler ADC 13.1-49.13 / 14.1-43.56, FortiOS 6.4.9 -> 7.4.7, PAN-OS 10.2.9-h1 / 11.1.2 / 11.2.4-h4.

The newest versions in the inventory date from 2025, so a brand-new advisory may cover every host running a product. Most advisories are scoped to a branch (3.0.x, 9.x, 7.0.x), and every product spans more than one branch, so a range query usually splits the fleet.

## Example: version range query (C1)

"Which hosts run OpenSSL >= 3.0.0 and < 3.0.14?" Save as `q.json`:

```json
{
  "size": 100,
  "_source": ["hostname", "product", "version_raw", "environment", "internet_facing", "owner_team"],
  "query": {
    "bool": {
      "filter": [
        {"term": {"product": "OpenSSL"}},
        {"range": {"version": {"gte": "3.0.0", "lt": "3.0.14"}}}
      ]
    }
  },
  "sort": [{"internet_facing": "desc"}, {"version": "asc"}]
}
```

```bash
elastic --json es search --index secops-software --input-file q.json
```

Expect 88 hits (of 200 OpenSSL installs), 9 of them internet-facing prod. Add `{"term": {"internet_facing": true}}`
to the filter to get only those 9. Then look up `host_id` values in `secops-assets` (`terms` query on `id`) for
`last_patched`, `criticality` and `notes`.

Hybrid search over past incidents (rrf: set `rank_window_size` to at least `size`):

```json
{
  "size": 10,
  "retriever": {"rrf": {"rank_window_size": 50, "retrievers": [
    {"standard": {"query": {"multi_match": {"query": "Ivanti Connect Secure exploitation integrity checker", "fields": ["title", "description", "resolution"]}}}},
    {"standard": {"query": {"semantic": {"field": "description_semantic", "query": "Ivanti Connect Secure exploitation integrity checker"}}}}
  ]}},
  "_source": ["id", "title", "status", "opened_at", "affected_hosts", "affected_products", "cve_ids"]
}
```

## Sample docs

`secops-software`:
```json
{"id": "SW-01140", "host_id": "HST-0224", "hostname": "vpn-edge-pit-01", "vendor": "Ivanti", "product": "Ivanti Connect Secure", "version": "22.7.2.3", "version_raw": "22.7R2.3", "install_path": "firmware", "package_source": "appliance-firmware", "environment": "prod", "owner_team": "network-edge", "internet_facing": true, "detected_at": "2026-11-01T17:50:20Z"}
```

`secops-assets`:
```json
{"id": "HST-0224", "hostname": "vpn-edge-pit-01", "fqdn": "vpn-edge-pit-01.pit.quarrymoor.internal", "environment": "prod", "role": "edge-appliance", "os": "Ivanti ICS appliance", "os_version": "ISA6000", "owner_team": "network-edge", "internet_facing": true, "location": "Pittsburgh PA HQ datacenter", "site": "pit", "criticality": "critical", "business_service": "Remote access VPN", "ip_address": "10.10.18.160", "public_ip": "203.0.113.157", "last_patched": "2025-10-08T02:52:47Z", "last_seen": "2026-11-01T17:50:20Z", "notes": "Part of an HA pair. Upgrade from 22.7R2.3 to current Connect Secure release deferred twice (peak season change freeze in Dec, then HA failover concern in Mar). Vendor mitigation applied in Jan after the integrity-checker finding. Follow-up upgrade ticket still open."}
```

`secops-incidents` (prose shortened):
```json
{"id": "INC-2026-0273", "title": "Expired security exception EXC-0412 for Log4j 2.14.1 on PIT WMS servers", "category": "patch-sla", "severity": "medium", "status": "open", "opened_at": "2026-10-21T09:54:06Z", "affected_host_ids": ["HST-0059", "HST-0067"], "affected_hosts": ["wms-prd-pit-03", "wms-prd-pit-07"], "affected_products": ["Apache Log4j"], "cve_ids": ["CVE-2021-44228"], "detection_source": "Exception expiry automation", "assigned_team": "wms-apps", "related_runbook_ids": ["RB-004", "RB-030"], "related_incident_ids": ["INC-2026-0072"], "description": "Automated ticket: security exception EXC-0412 (log4j-core 2.14.1 in vendor connector jar) expired 2026-09-30 with no renewal and no vendor rebuild...", "resolution": "Open. The wms-apps team is evaluating a manual library swap..."}
```

`secops-runbooks` (steps shortened):
```json
{"id": "RB-007", "title": "Emergency patching for remote-access VPN and ADC appliances", "applies_to": ["Pulse Secure Connect Secure", "Citrix ADC", "NetScaler ADC", "Ivanti Connect Secure"], "category": "edge-devices", "owner_team": "netops", "status": "published", "version": "1.3", "last_reviewed": "2024-02-19T15:00:00Z", "review_interval_days": 180, "summary": "Use this procedure for urgent security updates to the Pulse Secure and Citrix ADC devices...", "steps": "1. Log into the Pulse Secure Connect Secure admin console..."}
```

## Stories in the data

1. **Edge appliances stuck on old firmware.** All 15 `role: edge-appliance` hosts are owned by `network-edge`, and most are internet-facing with `last_patched` 8 to 15 months ago. Ivanti Connect Secure HA pair `vpn-edge-pit-01/02` is on 22.7R2.3. `vpn-edge-rtm-01` is an end-of-life Pulse Secure 9.1R18.2 box kept for Rotterdam contractors. NetScaler pair `adc-edge-pit-01/02` (customer portal) is on 13.1-49.13. FortiGates `fw-rtm-01` (6.4.9, EOL), `fw-reno-01` (7.0.12) and `fw-cmh-01` (7.0.14) are behind. `pa-use1-01` runs PAN-OS 11.1.2. Any new Ivanti, NetScaler, FortiOS or PAN-OS advisory lands on several of these.
2. **We have seen this before (same product family).** INC-2026-0017 (Jan): mass exploitation attempts on the Ivanti pair, and the Integrity Checker found 2 unexpected files on pit-01. It was resolved by factory reset, but the upgrade moved to INC-2026-0033, which is **still in_progress** after two deferrals. INC-2026-0096: NetScaler session-token disclosure review on the ADC pair, with the firmware upgrade **not done** (responder policies broke on 14.1). INC-2025-0126 and INC-2026-0137: risk acceptances on the EOL Pulse box and the old FortiGates.
3. **The runbook is out of date.** The edge runbook RB-007 was last reviewed in Feb 2024. It is owned by `netops` (the team was renamed `network-edge`) and still says "Pulse Secure" and "Citrix ADC", targets a 9.1 baseline, and has no Integrity Checker or session-kill step. The Ivanti-specific RB-008 is still a `draft` (v0.4, written during the January incident). RB-025 (robotics patching) dates from 2024 too.
4. **One team never patches.** `robotics-controls` owns 22 fleet controllers and PLC gateways, all on Ubuntu 18.04 with OpenSSH 7.6p1, sudo 1.8.21p2, OpenSSL 1.1.1, glibc 2.27 and Python 3.6.9, and `last_patched` 11 to 18 months ago ("vendor-certified image"). Quarterly patch-SLA tickets keep closing as `risk_accepted`, each one more exasperated: INC-2025-0121, INC-2026-0056, INC-2026-0136, INC-2026-0222. `fleetctl-prd-cmh-02` is internet-facing via an integrator NAT rule (INC-2026-0173). Any OpenSSH, sudo or glibc advisory hits this team hardest.
5. **Log4j never fully went away.** INC-2026-0072 (Log4Shell-style response, March) found log4j-core 2.14.1 shaded inside a vendor WMS jar that package inventory missed. `wms-prd-pit-03` and `wms-prd-pit-07` kept it under exception EXC-0412, which expired 2026-09-30. INC-2026-0273 (opened in the last 2 weeks) is still open. `wms-dev-use1-01` still has log4j 1.2.17.

Extra hooks: Jenkins controller `jenkins-prd-pit-01` on 2.426.2. Jira 8.20.30 and Confluence 7.19.16 (old LTS) on one node each. Redis 7.x across the cache tier. A fresh open ticket (INC-2026-0291) for OpenSSL 3.0.x < 3.0.14 on the internet-facing web tier.

## Gotchas

- **`version` is normalized, `version_raw` is what vendors print.** Translate advisory ranges before querying:
  OpenSSH `9.8p1` -> `9.8.1`. sudo `1.9.5p2` -> `1.9.5.2`. OpenSSL letter releases `1.1.1w` -> `1.1.1.23` (a=1 ... z=26).
  NetScaler `14.1-43.56` -> `14.1.43.56`. PAN-OS `10.2.9-h1` -> `10.2.9.1`. Ivanti `22.7R2.5` -> `22.7.2.5`.
  ESXi and vCenter `8.0 U2d` -> `8.0.2.4` (Update number = 3rd part, letter = 4th). OpenJDK `1.8.0_402` -> `8.0.402`.
  Everything else is stored as-is. Display `version_raw` to humans.
- `product`, `hostname`, `environment` and the other filter fields are `keyword`: use `term`/`terms` with exact values (`"OpenSSL"`, not `"openssl"`). Run a `terms` aggregation on `product` to list the names.
- Linux distros backport fixes without changing the upstream version (for example Ubuntu's OpenSSL 3.0.2 may be patched). Treat a range match as "potentially exposed, confirm with the package changelog". RB-005 says the same.
- `closed_at` is absent on open tickets. Date fields are top-level ISO 8601 and get shifted to "now" at load time, so query relative ranges (`now-14d`) rather than fixed dates.
- `secops-software` has no semantic field. Use `secops-incidents` and `secops-runbooks` for "have we seen anything like it" and "what's our playbook".
- rrf: set `rank_window_size` >= `size` (the default 10 fails with `size: 20`).
