# NightVision iOS 26 / Xcode 26 Setup Guide

**Date**: October 25, 2025
**Xcode Version**: 26.0.1
**iOS Version**: 26.0.1
**Device**: iPhone 17 Pro Max
**Branch**: `iOS-26-update`
**React Native Version**: 0.71.11
**Node Version**: Checked via `.node-version`
**Ruby Version**: Checked via `.ruby-version`

This document covers **EVERYTHING** required to build and run NightVision on iOS 26 with Xcode 26, including all errors encountered, fixes applied, and workflow notes.

---

## Table of Contents

1. [Overview](#overview)
2. [Initial Context](#initial-context)
3. [Critical Non-Committed Fixes](#critical-non-committed-fixes)
4. [Committed Changes](#committed-changes)
5. [Step-by-Step Setup Guide](#step-by-step-setup-guide)
6. [All Errors Encountered and Solutions](#all-errors-encountered-and-solutions)
7. [Warnings (Fixed and Remaining)](#warnings-fixed-and-remaining)
8. [Xcode Configuration Details](#xcode-configuration-details)
9. [Development Workflow Notes](#development-workflow-notes)
10. [Troubleshooting](#troubleshooting)
11. [Summary of All Changes](#summary-of-all-changes)

---

## Overview

When upgrading to iOS 26 / Xcode 26, several compatibility issues prevented the app from building. This document captures the complete journey from initial setup attempt to successful deployment.

### What Was Fixed

When upgrading to iOS 26 / Xcode 26, several compatibility issues prevented the app from building:

1. **SPAlert library API change** (breaking change in node_modules)
2. **iOS deployment target** incompatibility (Xcode 26 requires minimum iOS 12.0)
3. **Boost library** download/checksum issues during pod install
4. **React warnings** causing performance issues (observer deprecation, missing keys)
5. **Camera flickering** due to deprecated mobx-react-lite API

---

## Critical Non-Committed Fixes

### ⚠️ IMPORTANT: SPAlert Native Bridge Fix

**Problem**: The `react-native-overlay` package uses the old SPAlert v4 API, but SPAlert v5.1.8 (installed via SPIndicator dependency) uses a completely new AlertKit API.

**Status**: ❌ **NOT COMMITTED** (changes are in `node_modules/` which is gitignored)

**Impact**: Without this fix, the build will fail with errors:
```
Cannot find type 'SPAlertIconPreset' in scope
Cannot find type 'SPAlertHaptic' in scope
Module 'SPAlert' has no member named 'dismiss'
Missing argument for parameter 'on' in call
```

**Fix Required After Every `yarn install`**:

Edit: `node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift`

```swift
import SPAlert

@objc(RNAlert)
class RNAlert: NSObject {
  @objc(show:)
  func show(options: NSDictionary) -> Void {
    let title = options["title"] as! String
    let message = options["message"] as! String
    let duration = options["duration"] as? Float ?? 2
    var icon: AlertIcon
    var haptic: AlertHaptic

    switch options["preset"] as? String {
    case "error":
      icon = .error
    case "spinner":
      icon = .spinnerSmall
    case "heart":
      icon = .heart
    default:
      icon = .done
    }

    switch options["haptic"] as? String {
    case "error":
      haptic = .error
    case "warning":
      haptic = .warning
    case "success":
      haptic = .success
    default:
      haptic = .none
    }

    let view = AlertAppleMusic17View(
      title: title,
      subtitle: message,
      icon: icon
    )
    view.duration = TimeInterval(duration)
    view.haptic = haptic

    DispatchQueue.main.async {
      guard let window = UIApplication.shared.windows.filter({ $0.isKeyWindow }).first else { return }
      view.present(on: window)
    }
  }

  @objc(dismissAll)
  func dismissAll() -> Void {
    AlertKitAPI.dismissAllAlerts()
  }
}
```

**Recommended Solution**: Use [patch-package](https://www.npmjs.com/package/patch-package) to persist this fix:

```bash
yarn add -D patch-package postinstall-postinstall
yarn patch-package @react-native-library/overlay
```

Then add to `package.json`:
```json
{
  "scripts": {
    "postinstall": "patch-package"
  }
}
```

---

## Committed Changes

All these changes are committed to the `iOS-26-update` branch:

### 1. Bundle Identifier Change

**File**: `ios/NightVision.xcodeproj/project.pbxproj`

**Change**: `net.darkce.nvd` → `net.darkce.nvd.dev`

**Reason**: Allows development build to coexist with App Store version on the same device.

### 2. Development Team Configuration

**File**: `ios/NightVision.xcodeproj/project.pbxproj`

**Change**: Updated `DEVELOPMENT_TEAM` to `6X5627QSZY`

**Reason**: Required for code signing in Xcode 26.

### 3. Boost Library URL Fix

**File**: `node_modules/react-native/third-party-podspecs/boost.podspec` (temporary manual edit)

**Change**: Updated download URL from `boostorg.jfrog.io` to `archives.boost.io`

**Reason**: The jfrog.io mirror had checksum/corruption issues. This was a one-time manual fix during initial setup.

**Status**: ❌ Not committed (in node_modules), but should not be needed again after initial `pod install`.

### 4. iOS Deployment Target Fix

**File**: `ios/Podfile`

**Change**: Added post_install hook:

```ruby
post_install do |installer|
  react_native_post_install(
    installer,
    :mac_catalyst_enabled => false
  )
  __apply_Xcode_12_5_M1_post_install_workaround(installer)

  # Fix deployment target warnings - set minimum to iOS 12.0
  installer.pods_project.targets.each do |target|
    target.build_configurations.each do |config|
      if config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 12.0
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '12.0'
      end
    end
  end
end
```

**Reason**: Xcode 26 requires minimum iOS 12.0, but many pods defaulted to iOS 11.0.

### 5. React Key Prop Warning Fix

**File**: `src/screens/SettingsScreen/components/AppPromoteSection.tsx`

**Change**: Added `key={app.id}` to mapped ListCell components.

**Before**:
```tsx
{apps.map((app) => (
  <ListCell
    style={$recommend}
```

**After**:
```tsx
{apps.map((app) => (
  <ListCell
    key={app.id}
    style={$recommend}
```

**Reason**: Fixed React warning about missing keys in list rendering.

### 6. Observer/ForwardRef API Update (CRITICAL for camera performance)

**Files**:
- `src/components/DepthCamera/DepthCamera.tsx`
- `src/components/DepthCamera/DistanceRect.tsx`

**Change**: Updated from deprecated mobx-react-lite API

**Before**:
```typescript
export const DepthCamera = observer<DepthCameraProps, DepthCameraViewRef>(
  (props, ref) => { ... },
  { forwardRef: true },
);
```

**After**:
```typescript
import { forwardRef } from 'react';

export const DepthCamera = observer(
  forwardRef<DepthCameraViewRef, DepthCameraProps>((props, ref) => {
    ...
  }),
);
```

**Reason**: The deprecated `{ forwardRef: true }` API was causing excessive re-renders, resulting in **severe camera viewfinder flickering** on iOS 26. This fix is critical for app usability.

---

## Step-by-Step Setup Guide

### For Fresh Clone or After `yarn install`:

1. **Install JavaScript dependencies**:
   ```bash
   yarn install
   ```

2. **⚠️ CRITICAL: Apply SPAlert fix** (see [Critical Non-Committed Fixes](#critical-non-committed-fixes)):
   - Manually edit `node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift`
   - OR set up patch-package (recommended)

3. **Install iOS dependencies**:
   ```bash
   cd ios
   pod install
   cd ..
   ```

   **Note**: If you encounter boost library errors during the first-ever `pod install`, manually edit:
   `node_modules/react-native/third-party-podspecs/boost.podspec`

   Change line 13-14 to:
   ```ruby
   spec.source = { :http => 'https://archives.boost.io/release/1.76.0/source/boost_1_76_0.tar.bz2',
                   :sha256 => 'f0397ba6e982c4450f27bf32a2a83292aba035b827a5623a14636ea583318c41' }
   ```

   Then run `pod install` again. This is typically only needed once.

4. **Open Xcode**:
   ```bash
   open ios/NightVision.xcworkspace
   ```

5. **Configure code signing in Xcode**:
   - Select the NightVision project → NightVision target
   - Go to "Signing & Capabilities"
   - Check "Automatically manage signing"
   - Select your Team (Apple ID)

6. **Apply Xcode recommended settings** (if prompted):
   - Accept all recommended changes EXCEPT:
   - ⚠️ Keep "Enable User Script Sandboxing" **UNCHECKED** (React Native requires it disabled)

7. **Connect iPhone and build**:
   - Connect iPhone 17 Pro Max via USB
   - Select device in Xcode
   - Click Run (⌘R)

8. **Trust developer certificate** (first time only):
   - On iPhone: Settings → General → VPN & Device Management
   - Tap your Apple ID → Trust

---

## Troubleshooting

### Build Errors

#### "Cannot find type 'SPAlertIconPreset'"
**Cause**: SPAlert native bridge fix not applied
**Solution**: Apply the fix in `node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift` (see [Critical Non-Committed Fixes](#critical-non-committed-fixes))

#### "IPHONEOS_DEPLOYMENT_TARGET is set to 11.0"
**Cause**: Podfile post_install hook not applied
**Solution**: Verify changes in `ios/Podfile`, then run `pod install`

#### "Verification checksum was incorrect" (boost)
**Cause**: Boost library download issue
**Solution**: Update boost.podspec URL (see step 3 in setup guide)

### Runtime Issues

#### Camera viewfinder flickering
**Cause**: Deprecated observer API still in use
**Solution**: Verify `DepthCamera.tsx` and `DistanceRect.tsx` use `observer(forwardRef(...))` pattern

#### App crashes on launch
**Cause**: Bundle identifier conflict
**Solution**: Verify bundle ID is `net.darkce.nvd.dev` (not `net.darkce.nvd`)

---

## Initial Context

### User Goal
Run the NightVision Swift app (open-source LiDAR-based night vision app) on a physical iPhone 17 Pro Max running iOS 26.0.1, while keeping the ability to have the App Store version installed simultaneously.

### Starting Point
- Fresh checkout of the repository
- macOS with Xcode 26.0.1 installed
- iPhone 17 Pro Max with iOS 26.0.1
- iOS 26.0.1 Simulator also installed
- Repository has open-source code up to v1.8.0 (v1.8.1+ is closed-source)

### Initial Question
"How do I run this Swift app from this repo on my physical iPhone please?"

---

## All Errors Encountered and Solutions

### Error #1: Boost Library Checksum Mismatch

**When**: During initial `pod install` via `yarn install`

**Error Message**:
```
Error installing boost
Verification checksum was incorrect, expected f0397ba6e982c4450f27bf32a2a83292aba035b827a5623a14636ea583318c41, got 9c2f4b99bc7ddb95a8babff8ba78a4108aa0951243ea919166a7e2e279825502
```

**Root Cause**: React Native 0.71.11 uses boost 1.76.0, and the JFrog Artifactory mirror (`boostorg.jfrog.io`) was serving corrupted/modified files.

**Solution**: Updated boost.podspec to use `archives.boost.io` mirror:

```ruby
# In node_modules/react-native/third-party-podspecs/boost.podspec
spec.source = { :http => 'https://archives.boost.io/release/1.76.0/source/boost_1_76_0.tar.bz2',
                :sha256 => 'f0397ba6e982c4450f27bf32a2a83292aba035b827a5623a14636ea583318c41' }
```

**Status**: ❌ Not committed (in node_modules). Usually only needed once during initial setup. Subsequent `pod install` runs use cached version.

### Error #2: SPAlert Type Errors (CRITICAL - Build Breaking)

**When**: During Xcode build

**Error Messages**:
```
/Users/kenny/GitHub/NightVision/node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift:11:17
Cannot find type 'SPAlertHaptic' in scope

/Users/kenny/GitHub/NightVision/node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift:10:17
Cannot find type 'SPAlertIconPreset' in scope

/Users/kenny/GitHub/NightVision/node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift:35:16
Cannot find 'SPAlertView' in scope

/Users/kenny/GitHub/NightVision/node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift:49:5
Module 'SPAlert' has no member named 'dismiss'

/Users/kenny/GitHub/NightVision/node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift:44:20
Missing argument for parameter 'on' in call
```

**Root Cause**: SPAlert underwent a major API rewrite from v4 to v5. The `react-native-overlay` package uses old API (`SPAlertView`, `SPAlertIconPreset`, `SPAlertHaptic`, `SPAlert.dismiss()`), but SPIndicator dependency pulls in SPAlert v5.1.8 which uses new AlertKit API (`AlertAppleMusic17View`, `AlertIcon`, `AlertHaptic`, `AlertKitAPI.dismissAllAlerts()`).

**Solution**: See [Critical Non-Committed Fixes](#critical-non-committed-fixes) section for complete code.

**Status**: ⚠️ **MUST BE REAPPLIED AFTER EVERY `yarn install`** - Use patch-package to automate.

---

## Warnings (Fixed and Remaining)

### Fixed Warnings

#### 1. ✅ "Each child in a list should have a unique 'key' prop"
**File**: `src/screens/SettingsScreen/components/AppPromoteSection.tsx`

**Warning**:
```
Each child in a list should have a unique "key" prop.
Check the render method of `AppPromoteSection`.
```

**Fix**: Added `key={app.id}` to mapped ListCell components.

**Impact**: Prevents React from creating unnecessary components and improves render performance.

#### 2. ✅ "observer(fn, { forwardRef: true }) is deprecated"
**Files**:
- `src/components/DepthCamera/DepthCamera.tsx`
- `src/components/DepthCamera/DistanceRect.tsx`

**Warning**:
```
[mobx-react-lite] `observer(fn, { forwardRef: true})` is deprecated, use `observer(React.forwardRef(fn))`.
Component Stack:
View
AppContainer
NightVision(RootComponent)
```

**Fix**: Updated to modern API using `observer(forwardRef(...))` pattern.

**Impact**: **CRITICAL** - This was causing the camera viewfinder to flicker severely. Fixed camera performance issues.

#### 3. ✅ iOS Deployment Target Warnings
**Error**:
```
The iOS deployment target 'IPHONEOS_DEPLOYMENT_TARGET' is set to 11.0, but the range of supported deployment target versions is 12.0 to 26.0.99.
```

**Fix**: Added post_install hook in Podfile to enforce iOS 12.0 minimum.

**Impact**: Prevents build warnings for all CocoaPods dependencies.

### Remaining Warnings (Safe to Ignore)

These warnings are from third-party dependencies and don't affect app functionality:

#### React Native Internal Warnings
- Function declarations without prototypes (C deprecations)
- Designated initializer issues in RCTSurfaceHostingProxyRootView.mm
- UIKit deprecated APIs (UIBlurEffectStyle variants requiring iOS 13.0+)
- 'automaticallyAdjustsScrollViewInsets' deprecated

#### Third-Party Library Warnings
- **boost**: Deprecated unary_function, builtin __has_trivial_* deprecations
- **folly**: char_traits deprecations, code will never be executed warnings
- **fmt**: char_traits<fmt::internal::char8_type> deprecations
- **libevent**: Implicit conversions, unused functions, syscall deprecations
- **glog**: syscall(2) deprecations
- **lottie-ios**: Generic parameter shadowing (Swift 6 mode warning)
- **react-native-device-info**: subscriberCellularProvider deprecated
- **react-native-gesture-handler**: Incompatible pointer types
- **react-native-iap**: Variable never mutated warnings
- **react-native-inappbrowser**: SFAuthenticationSession deprecated
- **RCT-Folly**: Pointer missing nullability type specifier
- **SPIndicator**: keyWindow deprecated in iOS 13.0

**Why These Are Safe**:
- Most are from React Native 0.71.11 dependencies (upgrading RN would require significant work)
- They're deprecation warnings, not errors
- The deprecated APIs still work in iOS 26
- These are known issues in the React Native 0.71.x ecosystem

---

## Xcode Configuration Details

### Recommended Settings Dialog

When opening the project in Xcode 26.0.1, you'll see this dialog:

**Settings to ACCEPT**:
- ✅ Enable Generated Asset Symbol Extensions
- ✅ Remove Embed Swift Standard Libraries Setting (all targets)
- ✅ Turn on Whole Module Optimization
- ✅ Enable String Catalog Symbol Generation
- ✅ Enable Parallelization in Command Line Builds

**Settings to REJECT**:
- ❌ **Enable User Script Sandboxing** - **MUST KEEP UNCHECKED**
  - React Native Metro bundler requires script access
  - CocoaPods build phases need unsandboxed access
  - Enabling this will cause build failures

**Settings That Are Optional** (can leave unchecked):
- Asset Symbol Extensions - Just a convenience feature

### Code Signing Configuration

1. Select **NightVision** project in left sidebar
2. Select **NightVision** target under TARGETS
3. Go to **Signing & Capabilities** tab
4. Check **"Automatically manage signing"**
5. Select your **Team** dropdown → Choose your Apple ID
6. Xcode automatically creates development provisioning profile

**Bundle Identifier**: `net.darkce.nvd.dev` (different from App Store version `net.darkce.nvd`)

**Development Team**: Updated to `6X5627QSZY` in project file

---

## Development Workflow Notes

### Metro Bundler and Hot Reloading

**What is Metro?**
- Metro is React Native's JavaScript bundler
- Watches for file changes in development mode
- Automatically pushes updates to the running app

**Fast Refresh (Hot Reloading)**:
- When you edit `.tsx`, `.ts`, `.js` files, changes appear **instantly** on device
- No need to rebuild or restart the app
- Works for: Component logic, styles, hooks, most React code
- This is why the flickering fix worked without rebuilding!

**What Requires Full Rebuild?**:
- Native iOS code changes (Swift, Objective-C, C++)
- Native dependency changes (Podfile modifications, new native modules)
- Xcode build settings changes
- Asset catalog changes
- Changes in `node_modules` native code

### Reloading the App

**During Development**:
- Press `r` in Metro bundler terminal → Reload JavaScript
- Shake iPhone → Tap "Reload" → Full reload
- Shake iPhone → Tap "Debug" → Open Chrome debugger

**Metro Bundler Commands**:
- `r` - Reload app
- `d` - Open developer menu
- `i` - Run on iOS simulator
- `a` - Run on Android
- `c` - Clear Metro cache (use if seeing stale code)

### Viewing Console Logs

**Method 1: Xcode Console** (Best for native errors)
- Bottom panel in Xcode (`Cmd + Shift + Y`)
- Shows both native iOS logs and React Native logs

**Method 2: macOS Console App** (All device logs)
- Open Console.app
- Select your iPhone in sidebar
- Filter by "NightVision"

**Method 3: Metro Bundler Terminal** (JavaScript logs)
- Terminal where you ran the app shows JS errors/warnings
- `console.log()` output appears here

**Method 4: Chrome Debugger** (Full JavaScript debugging)
- Shake iPhone → Debug → Opens Chrome
- Full breakpoint debugging, console, network inspection

### Common Development Commands

```bash
# Clean and rebuild
cd ios
rm -rf Pods Podfile.lock
pod install
cd ..

# Clean Metro bundler cache
yarn start --reset-cache

# Clean Xcode build
# In Xcode: Product > Clean Build Folder (Cmd+Shift+K)

# Run on specific simulator
npx react-native run-ios --simulator="iPhone 15 Pro"

# Run on physical device (must be connected)
npx react-native run-ios --device="Kenny's iPhone"
```

### Debugging Tips

**App Crashes on Launch**:
1. Check Xcode console for crash logs
2. Look for red errors in Metro bundler
3. Try clearing Metro cache: `yarn start --reset-cache`
4. Clean build folder in Xcode

**Changes Not Appearing**:
1. Reload app (press `r` in Metro, or shake device → Reload)
2. If still not working: `yarn start --reset-cache`
3. Last resort: Clean build in Xcode + restart Metro

**Build Errors After Updating Dependencies**:
1. Reapply SPAlert fix (if you did `yarn install`)
2. `cd ios && pod install`
3. Clean build folder in Xcode

---

## Summary of All Changes

### Files Modified (Committed):
✅ `ios/Podfile` - iOS deployment target fix
✅ `ios/Podfile.lock` - Updated dependencies
✅ `ios/NightVision.xcodeproj/project.pbxproj` - Bundle ID, dev team, build settings
✅ `src/components/DepthCamera/DepthCamera.tsx` - Observer API update
✅ `src/components/DepthCamera/DistanceRect.tsx` - Observer API update
✅ `src/screens/SettingsScreen/components/AppPromoteSection.tsx` - React key prop

### Files Modified (NOT Committed - Must Reapply):
⚠️ `node_modules/@react-native-library/overlay/ios/RNAlert/RNAlert.swift` - SPAlert API migration
⚠️ `node_modules/react-native/third-party-podspecs/boost.podspec` - URL fix (one-time, shouldn't be needed again)

### Key Takeaway:
**Always apply the SPAlert fix after `yarn install`** - this is the most critical non-committed change. Consider using patch-package to automate this.

---

## Commits on `iOS-26-update` Branch

1. **Update iOS project for Xcode 26 and iOS 26.0.1 compatibility** (`dead14d`)
   - Bundle identifier change
   - Development team configuration
   - CocoaPods dependencies update

2. **Fix build errors and warnings for Xcode 26 compatibility** (`ce75ace`)
   - iOS deployment target warnings
   - CocoaPods project updates

3. **Fix React warning: Add missing key prop to AppPromoteSection** (`30feec5`)
   - React key prop warning fix

4. **Fix flickering camera viewfinder by updating deprecated observer API** (`8e78968`)
   - Observer/forwardRef API migration
   - Performance improvement

---

**Document Version**: 1.0
**Last Updated**: October 25, 2025
**Maintained By**: Development Team

Co-Authored-By: Claude <noreply@anthropic.com>
