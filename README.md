# Route Roulette installer

Installs [Route Roulette](https://github.com/SFLondon2Cologne/route-roulette) on a Mac, step by step. Route Roulette plans road cycling loops from your
front door and puts the best on a wheel to spin.

**You need an invitation.** The app itself is in a private repository, shared among friends. Without an invitation, the installer stops when it
gets to GitHub.

## Install

**[Watch the film first](https://sflondon2cologne.github.io/route-roulette-installer/)**: the whole installation, step by step, in about five minutes.

You need a Mac that stays on, with macOS 14 or later and 5 GB of free space, and a free [GitHub](https://github.com/signup) account. Accept your invitation,
open Terminal, paste this line and press Enter:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/SFLondon2Cologne/route-roulette-installer/main/install.sh)"
```

Choose the guided web page, or stay in Terminal. Both do the same. On the page, **Show me** plays the film of that step.

Paste the line again to update, to put something right, or to add an extra that you turned down. What is already done is skipped.

## What it does

1. Checks the Mac. It stops, changing nothing, if Route Roulette already runs from another folder.
2. Installs [Homebrew](https://brew.sh) if it is missing, and with it GitHub's tool, Node and Java.
3. Signs you in to GitHub and downloads the app to `route-roulette` in your home folder.
4. Sets the app up, and waits while you tap your front door and the maps arrive.
5. Asks you to stop the Mac from sleeping.
6. Offers extras, each of which you can turn down: your Garmin rides, 3D ride videos, [Tailscale](https://tailscale.com) for using the app away from home,
   and a shortcut that sends routes to Garmin Connect from an iPhone.

## What it touches

- **Your Mac password** is typed in Terminal, straight to macOS. The installer never sees it.
- **Your Garmin key**, if you add one, is saved in the app's folder, readable only by you, and sent only to Garmin.
- **The guided page** is served by your own Mac to your own Mac, at an address that is new each time. Nobody else can open it.
- **It contacts** nodejs.org, GitHub, Homebrew, Apple, npm and Gradle to install things, and Garmin, Remotion and Tailscale only if you choose those extras. There is no tracking.
- **The film's page** is hosted by GitHub, which logs its visitors' addresses. The films on the guided page come with the installer.
- **It leaves behind** only what it installed. Its own copy of Node is deleted when it ends.

The app has no login, so never open it to the internet: no port forwarding, and no Tailscale Funnel. The installer uses neither.

## The iPhone shortcut

`shortcut/Roulette to Garmin.shortcut` has two actions: Get Contents of URL, and Open File in Garmin Connect. `shortcut/source.plist` is the same thing
in readable form.

## Licence

[MIT](LICENSE): use it as you like, with no guarantee of any kind. Garmin and Garmin Connect are trademarks of Garmin, which has no connection with this project.
