# LTPC Worship Team Trivia

A phone-first, live multiplayer trivia game with team competition, a separate presentation screen, room PINs, shareable join links, QR code joining, live A/B/C/D vote activity, round standings, individual rankings, and an editable question bank.

## What's included

- **Three rounds:** Bible (10 seconds), General Knowledge (10 seconds), and History, General Knowledge & JMPM (15 seconds).
- **ABCD questions:** each question has exactly four choices and one correct answer.
- **Teams:** players choose a group when they join. Players are ranked individually and teams are ranked as groups.
- **Fair team scoring by default:** team score is the average points per member. Change to total team points in host setup if your groups are the same size.
- **Speed bonus:** a correct answer earns 1,000 points plus up to 500 speed points. Wrong or unanswered questions earn 0. Faster correct answers break ties.
- **Live big-screen voting:** the presentation view shows the vote count and the names under each answer choice in real time. Each player's phone reads only that player's own submitted answer; the full answer feed is host-only.
- **Round winners and final standings:** the host advances through each round and shows category results before the next one.
- **Question editor:** add, edit, and delete questions; add an image URL or upload a photo for Guess Who / picture questions; import or export the full question bank as JSON.
- **Pre-game rules:**
  1. Thou shall not Google.
  2. Search your heart, not your phone.
  3. Enjoy, and God bless you!

The sample questions are examples. Add your own JMPM-specific questions in the editor; church-specific facts are intentionally not guessed or prefilled.

---

## 1. Configure Firebase (required for multiplayer)

The website files are static, but live rooms need a shared database. Check your Firebase project's current usage limits and billing settings before the event.

1. Open [Firebase Console](https://console.firebase.google.com/) and create a project.
2. In Project settings, add a **Web App** and copy its config object.
3. In **Authentication → Sign-in method**, enable **Anonymous** sign-in.
4. In **Build → Realtime Database**, create a database. Copy the exact `databaseURL` Firebase gives you.
5. Open `firebase-config.js` and replace all placeholder values with your Firebase Web App values.
6. Open the Realtime Database **Rules** tab and paste the contents of `database.rules.json`. Publish the rules.

Do not use public read/write rules. The supplied rules require an authenticated user, restrict room controls and scores to the room host, and allow each player to submit only one answer per question.

### Important Firebase config note

Your Firebase web config is visible to website visitors by design. Database security comes from Authentication and the Realtime Database rules, not from hiding the config. Never put a service-account key or private server credential in this website.

---

## 2. Put the project on GitHub

1. Create a new repository on GitHub, for example `ltpc-worship-team-trivia`.
2. Upload **all files and folders in this project** to the repository's root. Keep `index.html`, `app.js`, `styles.css`, `firebase-config.js`, `questions.json`, and `database.rules.json` together.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select your default branch (usually `main`) and the `/ (root)` folder, then Save.
6. Wait for GitHub Pages to publish and open the website URL it provides.

No build step is needed. This project uses browser ES modules and Firebase's hosted JavaScript SDK.

---

## 3. Host a game night

1. Open the published site on the host laptop.
2. Select **Host a game**.
3. Rename the team names to your real groups and choose the scoring style.
4. Create the room. The host console shows a six-digit PIN and a shareable link.
5. Select **Open big screen** and put that new tab on the projector / TV. Keep the host console tab open to control the game. Open the big-screen tab in the same browser profile as the host console so it shares the host's session and can display the live vote feed.
6. Players scan the QR code, open the link, or enter the PIN on their phones. They enter a name and choose a team.
7. Read the rules on the big screen, then press **Start the game** in the host console.
8. Start each category, let the questions run, reveal answers, and show the round standings.

The big screen is a separate view. Use the host console to start rounds, reveal answers, and advance the game. The host must remain online during the quiz. For live vote names to appear, open the presentation tab from the host console on the same browser/device session and project that tab.

---

## 4. Customize questions (including picture questions)

Open **Edit Question Bank** from the host lobby.

- Select Bible, General Knowledge, or History, General Knowledge & JMPM.
- Add / edit / delete questions.
- Enter four answer choices and choose the correct letter.
- Add an explanation or fun fact that appears after the reveal.
- Paste an image URL or upload an image. Uploaded images are resized and compressed in the browser before being saved into the host's local question bank.
- Use **Export question bank** to save a JSON backup. Use **Import JSON** to load it again later.

**Where custom questions are saved:** the editor saves the question bank in the host browser's local storage. This means your custom questions stay on that host device/browser and are not automatically uploaded to GitHub or Firebase. Export a JSON backup after editing. Use the same host computer/browser for game night, or import the backup on the device you plan to host from.

**Privacy tip:** do not commit your custom answer-key file to a public GitHub repository. Keep the exported question bank private and import it on the host device. The sample `questions.json` is only a public starter set.

### Question bank format

The `questions.json` file is the starter bank. Each category has an `id`, `name`, `timeLimit`, and `questions` array. Each question has an `id`, `question`, four `options`, `answerIndex` (A = 0, B = 1, C = 2, D = 3), and optional `explanation` and `image` fields.

Keep the three category IDs as `bible`, `general`, and `jmpm` so the built-in category timing and round sequence stay correct. Bible and General Knowledge use 10 seconds. The third round uses 15 seconds.

---

## 5. Suggested game-night setup

- Put the host console on a laptop near the game facilitator.
- Put the presentation screen on the projector / TV.
- Ask participants to set their phones to automatic date and time for more consistent speed scoring.
- Make sure every group has at least two members, if possible.
- Test one sample room with a few phones before the actual event.
- Use the **average points per member** scoring mode when groups have different numbers of players.

## Limitations to understand

- This is a static website with Firebase as its live backend. It does not need a custom server, but it does need your Firebase project to be configured correctly.
- Scoring is controlled by the host browser. Firebase rules prevent ordinary player accounts from writing scores, but this is designed for a friendly church event rather than a high-stakes anti-cheat competition.
- The speed bonus uses the phone's reported elapsed time. Automatic date/time helps reduce device clock differences.
- Uploaded question images are compressed and stored in the host browser's local question bank. Large images can still make JSON exports bigger, so use clear, reasonably sized pictures.

Enjoy the game and God bless your fellowship!
