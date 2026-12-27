# Checking the game on family devices

An adult can do these checks. Record each result as **passed**, **failed** or **untested**, with the device type, operating system, browser version and game revision. For a failure, include the control you used and what happened. Keep the address, PIN, email code, backup, screenshots, recordings and family details private.

## On the protected family site

Wait until saves finish before closing any tab. Use **Lock and exit** before handing the device back.

- [ ] **Private backup · C05** — In **Parent Mode → Family data**, choose **Prepare backup**. Review the preview and any warnings, then choose **Download**. Open `isle-backup.json` privately in a local text editor. Check that the file contains the expected profile and records. Keep it in private storage. No upload or restore is needed.
- [ ] **Home-screen launch · C04** — After family sign-in, [install the game](deploy.md#home-screen-connection-and-updates) and launch it online from the new icon. Check that the same island opens, signing in again if asked. Parent Mode should still require its own PIN. Record if the browser offers only a bookmark.
- [ ] **Browser history · C01 and C04** — With observations saved, open Parent Mode in a browser tab. Navigate away in the same tab and use Back. The game should ask you to sign in or unlock again before showing parent records or downloads.
- [ ] **Renewal · C01 and C04** — After family access expires, reopen the installed game and renew with the email code. If a visit is still open, leave it open and use the separate sign-in link. Retry any pending save in the original tab. Confirm the island is still there and the parent records stay locked until you enter the parent PIN. Locking Parent Mode alone tests a different session.

## With invented data on a private test island

Use a separate test deployment for the exercises below. An incognito window or a second device on the family site still uses the same database. Leave the family record untouched. If there is no test island, mark these checks untested.

- [ ] **Touch and keyboard · T06 and T50** — Try Idea Basket, Story Portal and Change Lab. In portrait and landscape, open the on-screen keyboard, type a draft and open a clue. Return to the draft. Check that the words remain and Stop stays tappable. Try Stop again during quiet writing, a reward choice and a pending save. Check that the stopped screen stays put.
- [ ] **Reading and focus · T50** — Try 200% zoom, larger text, the device screen reader and reduced motion. Use Tab and Shift+Tab from the input source through the draft and Add idea. Check the visible focus ring, spoken topic, clue, unchanged draft and save message. Complete a visit by keyboard. Check the reading order through choices, stretch, finish and Parent Mode counts.
- [ ] **Tablet and laptop · C02** — Save a visit on the tablet. Check the same topic, idea and island on the laptop. On each device open the round in **Parent Mode → Rounds**. Save a new **Parent observation** on the laptop. Try saving a different note from the still-open tablet view. Expect a conflict and a visible tablet draft. Reopen the round and check the laptop note survived.
- [ ] **Interrupted save · C03** — Disconnect after loading a topic, add an invented idea and tap Stop. Look for **Not saved yet**. Keep the tab open, reconnect and choose **Retry save** if needed. Wait for **Your ideas are saved**. Check Parent Mode for one stopped round containing the idea once.
- [ ] **Optional speech · #45** — Follow the [offline speech checks](acceptance.md#optional-speech-on-a-device) using an invented phrase. Record whether a local transcript appeared, a correction was saved only after confirmation and microphone use ended. Check device privacy controls separately. If local processing cannot be verified, use typing or Parent scribe.

See the [acceptance record](acceptance.md#cloud-scenarios) for the technical checks and remaining coverage. A pass on one device applies only to that device and browser.
