// Made by film/make.ts.
export const chapters = [
 {
  "id": "start",
  "title": "Before you start",
  "optional": false,
  "from": 0,
  "captions": [
   "This film shows the whole installation, step by step. There is no sound.",
   "You need a Mac that stays on, a free GitHub account, and an invitation.",
   "Open the invitation that GitHub emails you, and accept it.",
   "Open Terminal: press Command and Space, type Terminal, and press Enter.",
   "Copy the line from the instructions, paste it into Terminal, and press Enter.",
   "Type 1 for the guided web page. Keep the Terminal window open until the end."
  ]
 },
 {
  "id": "mac",
  "title": "This Mac",
  "optional": false,
  "from": 35,
  "captions": [
   "First the installer checks your Mac. There is nothing for you to do.",
   "If a step ever stops, it says why. Put that right, then choose Try again."
  ]
 },
 {
  "id": "homebrew",
  "title": "Homebrew",
  "optional": false,
  "from": 46,
  "captions": [
   "Homebrew installs the tools the app needs. The page says when it needs your Mac password.",
   "Type it in the Terminal window and press Enter. Nothing shows as you type: that is normal.",
   "This is the longest wait. Leave it running, with the Mac awake."
  ]
 },
 {
  "id": "github",
  "title": "GitHub",
  "optional": false,
  "from": 64,
  "captions": [
   "The page shows a code, and copies it for you. Choose Open GitHub.",
   "Sign in with the account that was invited. Paste the code, and continue.",
   "Then authorise GitHub’s tool, so that it can download the app.",
   "Go back to the installer page. It carries on by itself."
  ]
 },
 {
  "id": "download",
  "title": "Download",
  "optional": false,
  "from": 85.5,
  "captions": [
   "Now it downloads the app. There is nothing for you to do."
  ]
 },
 {
  "id": "setup",
  "title": "Set up",
  "optional": false,
  "from": 90.5,
  "captions": [
   "It sets the app up and starts it. This takes a few minutes.",
   "If macOS asks about “node”, choose Allow. Otherwise your phone cannot reach the app."
  ]
 },
 {
  "id": "front-door",
  "title": "Front door",
  "optional": false,
  "from": 102,
  "captions": [
   "Your rides start at your front door. Choose Open Route Roulette.",
   "Search for your street or zoom in, then click your front door on the map.",
   "Set your average speed, and choose Save. Then go back to the installer page."
  ]
 },
 {
  "id": "maps",
  "title": "Maps",
  "optional": false,
  "from": 120,
  "captions": [
   "The app fetches the maps around your home. Wait until this says Done."
  ]
 },
 {
  "id": "awake",
  "title": "Stay awake",
  "optional": false,
  "from": 126,
  "captions": [
   "The app only answers while the Mac is awake. Choose Open settings.",
   "Turn on “Prevent automatic sleeping”.",
   "On a laptop, click Options to find it. Keep it plugged in, with the lid open.",
   "Go back to the installer page, and choose Done."
  ]
 },
 {
  "id": "garmin",
  "title": "Garmin",
  "optional": true,
  "from": 147,
  "captions": [
   "This is optional. Your Garmin rides teach the app your roads and your speed.",
   "You need a personal key from Garmin. Choose Open Garmin, and sign in.",
   "On Garmin’s Personal API Key page, choose Create Key.",
   "Read Garmin’s terms and conditions, and accept them.",
   "Choose how long the key lasts. One year means doing this least often. Then choose Create.",
   "Copy the key now: Garmin shows it only once. Only then choose Done.",
   "Go back to the installer, paste the key into the box, and choose Use this key.",
   "Treat the key like a password. If you lose it, delete it at Garmin and make another."
  ]
 },
 {
  "id": "video",
  "title": "Ride videos",
  "optional": true,
  "from": 194.5,
  "captions": [
   "Also optional: the app can turn your Garmin rides into 3D videos, with home left out.",
   "It needs Garmin connected, and macOS 15 or later. Choose Yes, and wait a few minutes."
  ]
 },
 {
  "id": "tailscale",
  "title": "Tailscale",
  "optional": true,
  "from": 207.5,
  "captions": [
   "Choose Yes to use the app on your phone away from home. Tailscale is free for personal use.",
   "Type your Mac password in Terminal when it asks. Nothing shows as you type.",
   "Tailscale opens. If macOS asks, allow it, and let it add a VPN configuration.",
   "Nothing? In Login Items & Extensions, click ⓘ by Network Extensions, and turn Tailscale on.",
   "Sign in by scanning the code on the installer page with your phone, or on the Mac.",
   "New to it? Google, Apple, Microsoft or GitHub makes your account. Remember which you chose.",
   "On the DNS page, choose Enable HTTPS. It makes the Mac’s name public, so rename it first if need be.",
   "Under Machines, open this Mac’s menu and choose Disable Key Expiry, so it stays signed in.",
   "Install Tailscale on your phone too. Log in the same way as on the Mac, and leave it on.",
   "The installer then gives you a private address. Only your own devices can open it."
  ]
 },
 {
  "id": "shortcut",
  "title": "iPhone shortcut",
  "optional": true,
  "from": 276,
  "captions": [
   "Optional, for iPhones: open the app full screen, and send routes to Garmin Connect.",
   "Point the iPhone’s camera at the code on the installer page, and open the link.",
   "Tap Add Shortcut. Keep its name, as the app looks for it.",
   "In Safari, open the address that the installer shows. Tap Share, then Add to Home Screen.",
   "Try it: choose a route and tap Save for Garmin. Allow what the iPhone asks the first time."
  ]
 },
 {
  "id": "end",
  "title": "All done",
  "optional": false,
  "from": 307,
  "captions": [
   "That’s it. Open Route Roulette, and spin the wheel.",
   "Paste the same line again at any time to update, or to add an extra you turned down."
  ]
 }
];
