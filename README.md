# Budget Tracker – Deploy to GitHub Pages

## One-time setup (5 minutes)

### Step 1: Create a GitHub account
Go to https://github.com and sign up (free).

### Step 2: Create a new repository
- Click the **+** icon → **New repository**
- Name it: `budget-tracker`
- Set to **Public**
- Click **Create repository**

### Step 3: Install Node.js (if you don't have it)
Download from https://nodejs.org (choose LTS version)

### Step 4: Open Terminal and run these commands

```bash
# Navigate to this folder (wherever you saved it)
cd path/to/budget-app

# Install dependencies
npm install

# Add your GitHub username to package.json
# Open package.json and change "homepage" to:
# "homepage": "https://YOUR-GITHUB-USERNAME.github.io/budget-tracker"

# Deploy!
npm run deploy
```

### Step 5: Enable GitHub Pages
- Go to your repo on GitHub
- Click **Settings** → **Pages**
- Under "Branch" select **gh-pages** → **Save**

### Step 6: Your app is live!
Visit: `https://YOUR-GITHUB-USERNAME.github.io/budget-tracker`

---

## Add to iPhone home screen
1. Open the URL in **Safari** (must be Safari)
2. Tap the **Share** button (box with arrow)
3. Scroll down and tap **"Add to Home Screen"**
4. Tap **Add**

It will appear as a dark app icon on your home screen and open fullscreen like a real app!

---

## Data
- Your spending data is saved in your phone's browser storage
- It persists between sessions automatically
- If you clear Safari data it will reset

