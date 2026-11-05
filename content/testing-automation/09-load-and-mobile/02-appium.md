---
title: Mobile automation with Appium
description: Architecture, Appium 3 setup, a first test, and mobile flakiness.
minutes: 11
objectives:
  - Explain the Appium client, server and driver model
  - Write a first WebdriverIO test
  - Choose stable mobile locators
---

## Explain it like I'm 10

Appium is a tool that automates mobile apps on Android and iOS for testing. Your test talks to an Appium server, which uses a driver to control a phone or emulator. Mobile tests are often flaky, so they need care.

It is like a remote-controlled robot hand pressing buttons on a phone. You tell the hand "tap Login", and a translator for that type of phone turns it into the right movement.

Tiny example: capabilities tell Appium "Android, this app, this device". Appium 3 wants special capability names to start with "appium:", so "automationName" becomes "appium:automationName". The test taps the button with accessibility id "login" and checks the next screen.

Words to know:
- Appium: an open-source tool for mobile app automation.
- Driver: a plugin that controls one platform, like Android.
- Emulator or simulator: a pretend phone running on a computer.
- Capabilities: settings describing the device and app.
- WebDriver: the standard protocol Appium speaks.
- Accessibility id: a stable label for finding elements.
- Flakiness: tests that fail at random.

## Architecture

Appium is a server speaking the W3C WebDriver protocol. A test client sends commands, and a **driver** translates them for the platform: **UiAutomator2** for Android, **XCUITest** for iOS. Language-neutral, and no app changes needed.

## Setup (Appium 3)

Node `^20.19 || ^22.12 || >=24`, and npm 10+ (Appium 3.9 at the time of writing). WebdriverIO 10, used below, asks for Node 22.19 or later.

```bash
npm install -g appium
appium driver install uiautomator2
appium driver install xcuitest      # macOS with Xcode only
appium driver doctor uiautomator2
appium
```

```ts
import { remote } from "webdriverio";

const driver = await remote({
  hostname: "127.0.0.1",
  port: 4723,
  capabilities: {
    platformName: "Android",
    "appium:automationName": "UiAutomator2",
    "appium:deviceName": "emulator-5554",
    "appium:app": "/path/app-debug.apk",
  },
});
await driver.$("~login").click();     // accessibility id
await driver.$("~email").setValue("ada@example.test");
await driver.deleteSession();
```

Non-standard capabilities take the `appium:` vendor prefix.

**Appium 3 changes:** old JSONWP and deprecated endpoints are removed, `--allow-insecure` features need a scope prefix like `uiautomator2:adb_shell` or `*:adb_shell`, and `GET /sessions` is now `GET /appium/sessions`, behind the `session_discovery` feature flag. Many `/appium/device/*` commands became driver `mobile:` execute methods, such as `mobile: lock`.

Locator order: accessibility id (`testID` in React Native), then platform-native (`-android uiautomator`, `-ios predicate string`), and XPath last, because it is slow and brittle.

Flake sources: animations (disable in the developer settings), slow emulators, permission dialogs (`appium:autoGrantPermissions`), network. Real device farms (BrowserStack, Sauce Labs, AWS Device Farm) find what emulators do not, though they cost more.

```ts run
const locator = (s: string) =>
  s.startsWith("~") ? "accessibility id" : s.startsWith("//") ? "xpath" : "unknown";
const caps = (p: string) => ({ platformName: p, "appium:automationName": p === "iOS" ? "XCUITest" : "UiAutomator2" });
console.log(locator("~login"), "|", locator("//android.widget.Button[1]"));
console.log(caps("iOS"));
```

## Exercise: prefix capabilities

W3C needs a vendor prefix on non-standard capabilities. Add `appium:` to any key that is not `platformName` and not already prefixed. Print the sorted keys.

```ts exercise id=caps
const raw: Record<string, string> = { platformName: "Android", deviceName: "x", "appium:app": "a.apk", automationName: "UiAutomator2" };
// TODO
```

```text expect id=caps
appium:app
appium:automationName
appium:deviceName
platformName
```

```ts solution id=caps
const raw: Record<string, string> = { platformName: "Android", deviceName: "x", "appium:app": "a.apk", automationName: "UiAutomator2" };
const keys = Object.keys(raw).map((k) => (k === "platformName" || k.includes(":") ? k : `appium:${k}`));
keys.sort().forEach((k) => console.log(k));
```

## Interview check

**Q: How does Appium work?**
> The client sends W3C WebDriver commands to the server, which routes them to a platform driver, such as UiAutomator2 or XCUITest, which drives the device.

**Q: Which locator is best?**
> Accessibility id: stable, cross-platform, and it improves accessibility. XPath is the last resort.

**Q: Emulator or real device?**
> Emulators for PR speed, real devices for release coverage of hardware, performance and vendor skins.

**Q: What changed in Appium 3?**
> A higher Node minimum, deprecated endpoints removed, scoped insecure feature flags.

**Q: Why are mobile tests flaky?**
> Animations, slow devices, OS dialogs, network and app state. Disable animations, reset state, and wait on conditions.
