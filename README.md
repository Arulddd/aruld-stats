# Stat Fiend by Aruld

Track your competitive Call of Duty stats from scoreboard screenshots: Hardpoint, Search and Destroy and Hijack.

The only official site is [statfiend.net](https://statfiend.net). The app only comes from there or from this page.

**[Download for Windows](https://github.com/Arulddd/aruld-stats/releases/latest/download/Stat-Fiend-Setup.exe)**

Your first 5 maps are free. After that you need an access key to add more: [get one here](https://statfiend.net/#buy).

Windows may show a blue warning because the app isn't signed. Click **More info**, then **Run anyway**.

## How it works

1. The first time it opens, type your in-game name. That's how it knows which player is you.
2. Upload a screenshot of the scoreboard, check the numbers and save.
3. See your form, trends and best maps for each mode.

Screenshots are read on your PC and never uploaded. The app goes online to check this page for new versions. If you say yes when it asks, it also tells Aruld you're using it: your in-game name, the app version and when you were last on. Your matches and stats aren't part of that, and you can switch it off at the bottom of the app.

If you link up with your team on the Team page, your in-game name and your maps are shared with everyone who has your team code. They're scrambled with that code before they leave your PC and kept in Aruld's Google Sheet, where they can't be read without it. Screenshots and notes are never shared. Leaving the team takes your maps out of the sheet.

## Taking screenshots

- Use the in-game scoreboard as late in the map as you can. It shows the map, your eliminations and your deaths. The end-of-match screen doesn't.
- Upload the full screenshot. Light cropping is fine.
- Names with unusual characters are often misread. Correct a name once and close misreads of it are fixed next time.
- K/D uses kills. Elim/D is the ratio the game shows.

## Your data

Matches are saved in `AruldStats` in your user folder, for example `C:\Users\you\AruldStats\matches.json`. Updating or uninstalling doesn't touch it. It's your only copy, so back it up now and then.

## Building it yourself

Install Node.js 22 and run `install.bat`. Pushing a new version number in `package.json` to `main` publishes a release. Small changes take about a minute; changes to the desktop window, installer or packages also rebuild and test the installer on Windows.

This is a fan project. It isn't affiliated with Activision.
