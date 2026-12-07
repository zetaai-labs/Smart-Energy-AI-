# 🤝 How We Work on GitHub – PetroSense AI

This guide shows **exactly** how each of us adds code to the project, step by step, in simple words.
Follow it every day and we will never break each other's work.

---

## 📌 The 5 Golden Rules

1. **Never push directly to `main` or `develop`.** Always use your own branch.
2. **One branch = one task.** Small and focused.
3. **Every change goes through a Pull Request (PR)** and needs **1 approval** from your pair partner.
4. **Pull `develop` every morning** before you start coding.
5. **Never commit secrets** (`.env`, API keys, passwords).

---

## 🌳 Our Branches

| Branch | What it is | Who can merge into it |
|---|---|---|
| `main` | Final, working version (production) | Only **Kuheli** and **Shivanshu** (Day 12 and Day 15) |
| `develop` | The team's shared working version | Anyone, **after PR approval** |
| `feat/<name>-<feature>` | Your work on one task | You |
| `fix/<name>-<bug>` | Fixing a bug | You |

**Branch name examples**

```text
feat/shivanshu-landing-page
feat/kuheli-copilot-chat
feat/biswabandita-websocket
feat/ravali-kpi-api
feat/pavani-isolation-forest
feat/nehal-prophet-forecast
fix/pavani-leak-false-alarm
```

---

## 👫 Review Partners

Your partner reviews your PR, and you review theirs.

| You | Your reviewer |
|---|---|
| Shivanshu | Kuheli |
| Kuheli | Shivanshu |
| Biswabandita | Nehal |
| Nehal | Biswabandita |
| Pavani | Ravali |
| Ravali | Pavani |

> If your partner is busy for more than 2 hours, ask anyone else in the team chat.

---

## 🧰 PART 1 – One-Time Setup (do this once, before Day 1)

### Step 1: Accept the GitHub invite
Check your email (or GitHub notifications) and click **Accept invitation** for the `petrosense-ai` repository.

### Step 2: Install the tools
- Git → https://git-scm.com
- Python 3.11 → https://www.python.org
- Node.js 20+ → https://nodejs.org
- VS Code or Cursor

### Step 3: Tell Git who you are
Use the **same email** as your GitHub account.

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### Step 4: Download (clone) the project

```bash
git clone https://github.com/<your-org>/petrosense-ai.git
cd petrosense-ai
```

### Step 5: Switch to the `develop` branch

```bash
git checkout develop
```

### Step 6: Create your `.env` files

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Fill in the keys that **Kuheli** shares privately. ⚠️ Never send keys in the group chat.

### Step 7: Test your access with a tiny first PR
Add your name to `docs/team.md`, then follow **Part 2** below. If your PR opens, your setup is ✅ done.

---

## 🔁 PART 2 – Daily Workflow (every task, every day)

### Step 1: Get the latest code
Start every morning with this:

```bash
git checkout develop
git pull origin develop
```

### Step 2: Create your branch for today's task

```bash
git checkout -b feat/<your-name>-<task>
```

Example:

```bash
git checkout -b feat/pavani-anomaly-severity
```

### Step 3: Write your code
Work **only in your own folders** where possible (see the ownership table in the README).
If you must change someone else's file, tell them first in the chat.

### Step 4: Check what you changed

```bash
git status
```

### Step 5: Save your work (commit)

```bash
git add .
git commit -m "feat(anomaly): add severity levels low to critical"
```

Commit often – small commits are easier to review.

**How to write commit messages**

```text
<type>(<area>): <what you did, in simple words>
```

| Type | Use it when | Example |
|---|---|---|
| `feat` | You added something new | `feat(pipeline): detect leak with flow balance` |
| `fix` | You fixed a bug | `fix(ws): reconnect when connection drops` |
| `ui` | Design or style change only | `ui(command-center): add glow to critical cards` |
| `docs` | README or documents | `docs(api): add forecast endpoint` |
| `test` | Tests | `test(alerts): check 5-min duplicate rule` |
| `refactor` | Cleaner code, same behaviour | `refactor(simulator): split fault functions` |

### Step 6: Upload your branch (push)

```bash
git push -u origin feat/<your-name>-<task>
```

### Step 7: Open a Pull Request
1. Go to the repo on GitHub. You will see a yellow box: **"Compare & pull request"**. Click it.
2. Set **base: `develop`** ← **compare: your branch**. ⚠️ Not `main`!
3. Fill in the PR template (it appears automatically).
4. On the right side, add your **review partner** as Reviewer.
5. Add a label (`frontend`, `backend`, `ml`, `copilot`, `analytics`, `bug`).
6. Click **Create pull request**.

⏰ **Deadline: open your PR by 8:00 PM every day.**

### Step 8: Review and merge
- Your partner reviews by **9:00 PM**.
- If they ask for changes, fix them on the **same branch**, then:

  ```bash
  git add .
  git commit -m "fix: review comments"
  git push
  ```

  The PR updates by itself.
- When approved ✅ and the checks are green, click **"Squash and merge"**.
- Click **"Delete branch"**.

### Step 9: Clean up on your laptop

```bash
git checkout develop
git pull origin develop
git branch -d feat/<your-name>-<task>
```

🎉 Done! Repeat from Step 1 for your next task.

---

## 🔍 How to Review a PR (for reviewers)

Open the PR → **Files changed** tab → check these:

- [ ] Does the code do what the PR says?
- [ ] Does it match the API contract in `docs/api.md`?
- [ ] No passwords, keys or `.env` files?
- [ ] No leftover `console.log` / `print` debug lines?
- [ ] Is there a screenshot (for UI) or a test / example output (for backend and ML)?
- [ ] Does it run on your laptop? (pull the branch if unsure)

Then click **Review changes** →
- **Approve** ✅ if it's good, or
- **Request changes** ✏️ with clear, kind comments, e.g. *"Can we rename `x` to `flow_rate` so it matches the data dictionary?"*

---

## ⚔️ Fixing a Merge Conflict

A conflict happens when two people changed the same lines. Don't panic. 🙂

```bash
git checkout develop
git pull origin develop
git checkout feat/<your-name>-<task>
git merge develop
```

Git will show the files with conflicts. Open them – you will see:

```text
<<<<<<< HEAD
your code
=======
their code
>>>>>>> develop
```

1. Keep the correct code (sometimes both parts), and delete the `<<<<<<<`, `=======`, `>>>>>>>` lines.
2. Save the file, then:

```bash
git add .
git commit -m "fix: resolve merge conflict with develop"
git push
```

> 💡 If you're not sure which code to keep, call the person who wrote the other part. Never delete someone's work without asking.

---

## 🐛 Reporting Bugs and Tasks (Issues)

1. Go to the **Issues** tab → **New issue**.
2. Title: short and clear, e.g. *"Pipeline page: leak marker not blinking on PL-2"*.
3. Write: **What happened**, **What should happen**, **Steps to repeat**, and add a screenshot.
4. Assign it to the **owner** of that feature and add a label.
5. In your PR description, write `Fixes #12` – the issue closes by itself when the PR merges.

---

## 📋 Our Project Board

We use **GitHub Projects** with 4 columns:

| To do | Doing | Review | Done |
|---|---|---|---|
| Tasks for the coming days | What you're working on **now** (max 2) | PR is open | PR merged |

Move your card yourself as you work. The board is how everyone sees progress without asking.

---

## ⏰ Daily Rhythm

| Time | What |
|---|---|
| 10:00 AM | Stand-up (15 min): *done yesterday / doing today / blocked?* |
| During the day | Code, commit often, ask in chat if blocked for more than 1 hour |
| 8:00 PM | Push + open PR |
| 9:00 PM | Partner reviews and merges into `develop` |

### Important dates

| Date | What happens |
|---|---|
| 15 Dec, 6 PM | 🔗 Integration day + mid demo |
| 18 Dec, 8 PM | 🧊 Feature freeze – after this, only bug fixes |
| 19 Dec | ☁️ Staging deploy (`develop` → `main` the first time) |
| 22 Dec | 🚀 Production release + final demo (tag `v1.0`) |

---

## 🚫 Never Do This

| ❌ Don't | ✅ Do instead |
|---|---|
| `git push origin main` | Push your branch, open a PR |
| `git push --force` on shared branches | Ask the team first |
| Commit `.env`, keys, big data files | Use `.env.example`; keep large data out of Git |
| One giant PR at the end of the week | Small PRs every day |
| Change the API without telling anyone | Update `docs/api.md` and tell the affected owner |
| Merge your own PR without review | Wait for your partner's ✅ |

---

## 🆘 Quick Help – Common Git Commands

| I want to... | Command |
|---|---|
| See which branch I'm on | `git branch` |
| See what I changed | `git status` / `git diff` |
| Undo changes in a file (not committed yet) | `git restore <file>` |
| Save work for later without committing | `git stash` → later `git stash pop` |
| See the history | `git log --oneline` |
| Get the latest `develop` into my branch | `git merge develop` (while on your branch) |
| Fix my last commit message | `git commit --amend -m "new message"` (only before pushing) |

---

<div align="center">

**Questions? Ask in the team chat – nobody gets stuck alone. 💪**

</div>