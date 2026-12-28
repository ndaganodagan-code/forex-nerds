# ForexNerds phone apps

Android and iPhone apps that show https://forexnerds.online. The website is on the branch `vercel` and doesn't change for the apps.

- `shared/app-mode.js` runs inside every page the apps open. It hides prices and pay buttons (members pay on the website only) and connects "Continue with Google" to the phone's own Google login. **If new pay buttons are added to the website, hide them here too, then build new apps.**
- `android/`: `FN_KEYSTORE=… FN_KEYSTORE_PASSWORD=… gradle assembleRelease`. The signing key is private and not in this repo. Raise `versionCode` for every new APK.
- `ios/`: needs a Mac. `brew install xcodegen && cd ios && xcodegen`, then open the project in Xcode. Putting it on real iPhones needs an Apple Developer account.
- Every push builds the Android app, opens it on a virtual phone and saves pictures on the branch `phone-apps-results`. Put `[iphone]` in the commit message to do the same for the iPhone app. That uses 7 to 17 Mac minutes, which are limited on a private repository.

Not in the apps yet: notifications. They need the website's server to send through Google's and Apple's app channels as well.
