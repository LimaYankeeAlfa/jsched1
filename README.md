# JSCHED mobile

This is the Android Studio and Xcode source project for the JSCHED teacher planner. The mobile builds use SQLite and app-private image files. The optional browser preview uses browser storage. Each installation starts with a sample timetable and keeps its own records.

## Android

1. Extract the entire ZIP. Install Node.js 24, Android Studio, JDK 21 and Android SDK Platform 35.
2. Open a terminal in the JSCHED-mobile folder containing package.json.
3. Run:

   ```sh
   npm ci
   npm run build
   npx cap sync android
   npm run android
   ```

4. In Android Studio select an emulator or USB-connected Android device and click Run. To generate a debug APK, use the Gradle assembleDebug task.

## iPhone and iPad

On a Mac with Xcode and CocoaPods installed, run:

```sh
npm ci
npm run build
npx cap sync ios
npm run ios
```

Select the App target, choose your signing team for a physical device and click Run. Simulator builds can be used for initial interface testing.

## Offline workflow

Enable **Reminders** and grant device permission. JSCHED schedules up to 60 upcoming class and deadline alarms in Manila time. Opening the app, returning to it, or saving changes refreshes the list. The OS controls delivery, including timing and Focus settings. Longer schedules require reopening the app to replenish the queue.

**Day status** records a forced or unforced cancellation. Open a class and use **Move lesson content** to preview where notes, materials, photos and linked tasks will go. Explicit task deadlines remain fixed. The student preview filters tasks on the teacher's device; it does not publish or message students.

## Verification

Run `npm test` using Node 24. The tests exercise actual SQLite constraints and rollback, image references, closure and restore behavior, and Manila-time alarm calculation. Run `npm run build` to build the shared interface.

On each device, schedule a class 12 minutes ahead, enable notifications, switch on airplane mode and close the app normally. Check delivery ten minutes before class. Repeat after cancelling the day and verify the alert is removed. Save a lesson photo, restart the app, and confirm the image and caption are still available. No backend account or cloud sync is configured.
