# CloudLab Works Home/Lab Access Control

Track the service dates and jobs that keep a smart home or homelab running. See which automations depend on a key before replacing it. Record the test you will run, then check off the cutover and retirement steps.

A useful first entry is a backup storage key. Record the next expiry and the backup jobs that use it. Set a reminder for two weeks before the deadline. Once the replacement is in use, restore a small file to check it works before retiring old access.

## Try it

Use Node.js 22 or later. There are no runtime dependencies or install scripts. For a one-time run from npm, use

```sh
npx @cloudlabworks/home-lab-access@0.1.0
```

For a permanent command, use `npm install --global @cloudlabworks/home-lab-access@0.1.0`, then run `home-lab-access`.

For a local install from a file, get the npm archive from the [0.1.0 release](https://github.com/cloudlabworks/home-lab-access/releases/tag/v0.1.0). In the directory where you saved it, run

```sh
npm install --global ./cloudlabworks-home-lab-access-0.1.0.tgz
home-lab-access
```

From a source checkout you can run `npm start` directly. The app opens a private link in your default browser. Leave the terminal running while using the dashboard. Ctrl+C stops the server. Run `home-lab-access --no-open` to print the private link without launching the browser.

Select **Try example** for a disposable seven-service workspace, or choose one of eight templates to get started. Examples disappear on exit. No sample services are added to your real workspace.

![Example workspace with a certificate, a rotation and upcoming renewals](https://raw.githubusercontent.com/cloudlabworks/home-lab-access/main/docs/overview.png)

## How decisions work

- A service can have a fixed expiry, recurring review, job check-in interval or a combination. The next action uses the earlier of the provider date and the last review plus the interval. A zero interval disables that timer. Dates use your computer’s local calendar.
- A due date, overdue date, failure, invalid report time or stale check-in is urgent. An active rotation or a missing first report also needs attention. A future date within the warning window counts as due soon. Conditions can overlap. The attention count includes each service only once.
- A successful job report cannot extend a credential. A review restarts only the review clock. Recording a renewal changes the provider date. Completing a rotation restarts the review interval and requires a new future date if the service had an expiry.
- Make the actual changes with your provider. The checklist records your confirmations. The app cannot independently prove revocation, issue secrets, enforce permissions or log in to a provider.
- A visible dashboard checks for updates once a minute. Calendar exports are snapshots of current and future deadlines plus warning dates. Replace old exports when dates change. The npm app runs no background scheduler. Poll the CLI or use a calendar for alerts when it is closed.

## Practical automations

Enable check-ins on a service by setting a positive number of hours. Set a daily job to 26 hours to allow for small delays. Copy its ID from `--list`. Have your scheduler report the actual outcome from the same OS account and workspace.

```sh
home-lab-access --list
home-lab-access --report SERVICE_ID ok
home-lab-access --report SERVICE_ID fail
home-lab-access --count
home-lab-access --summary
home-lab-access --due
home-lab-access --calendar > reminders.ics
```

Use one report per completed run, either `ok` or `fail`. A missed run becomes overdue after the configured hours since the last report. Until then, a service without any report is awaiting its first check. Give a dashboard or Stream Deck the numeric `--count` or the label-free JSON from `--summary`. The other commands can include service names. Commands work without a running dashboard. Treat a command error as unavailable.

For Home Assistant installations that can run the CLI in the same environment and read the same workspace, a [command line sensor](https://www.home-assistant.io/integrations/command_line/) can poll the number. A separate appliance or container cannot automatically see another machine's workspace. Check the count and total manually under the actual integration account before trusting a zero.

```yaml
command_line:
  - sensor:
      name: "Services needing attention"
      command: "home-lab-access --count"
      scan_interval: 900
```

## Local storage

The default storage folder is `~/.cloudlab-access`. Set `CLW_ACCESS_DIR` to a private absolute directory for another workspace. Use the same directory and account for the dashboard and CLI. On Unix, use directory mode 0700 and file mode 0600. The app limits a workspace to 500 services, 250 events and 2 MB. It rejects invalid backups. To transfer between the Mac and npm editions, export a JSON backup then restore it in the destination. Restore replaces the destination.

Keep credentials in a vault. Protect local data, exports and the session link. The app stores plain-text operational metadata. Keep it on a trusted machine. See the [privacy policy](https://github.com/cloudlabworks/home-lab-access/blob/main/PRIVACY.md).

## Mac app

**CloudLab Works Access** runs on macOS 14 and later. The Mac build has its own sandbox and uses bundled resources. It can schedule optional local reminders at 9 AM for up to 60 distinct future warning and due dates. Reopen to refill the schedule. Job check-ins in the Mac workspace are manual. Use the npm edition for automated reporting.

For a local development build, install Apple’s command line tools and run `./mac/build-local.sh` from a source checkout. The result in `build/` is ad hoc signed for local use. For Xcode, open `CloudLab Works Access.xcodeproj` and select your own signing team. The project can be regenerated using XcodeGen and `project.yml`.

## Troubleshooting and development

If a second writer saves first, reload the browser tab before editing again. If a crash left a write.lock file, first stop all writers and back up the folder, then remove only the stale write.lock. A malformed workspace is left untouched. Keep the original safe and restore a known backup into a fresh workspace.

Run `npm test` in a checkout to exercise dates, rotations, local storage, request validation and the CLI with temporary data. Report issues with fictional records at [GitHub Issues](https://github.com/cloudlabworks/home-lab-access/issues).

MIT © CloudLab Works. Independent project with no vendor affiliation.
