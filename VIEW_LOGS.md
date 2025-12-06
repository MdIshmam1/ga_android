# How to View React Native Logs in Terminal

## Issue
When running the app from Xcode, logs only appear in Xcode's console, not in the terminal.

## Solutions

### Option 1: View Metro Bundler Logs (Recommended)
The Metro bundler terminal (where you ran `npm start` or `react-native start`) shows all `console.log()` statements from your React Native code.

1. **Find the Metro terminal window** - This is the terminal where you started the Metro bundler
2. **Check for logs** - All `console.log()`, `console.warn()`, and `console.error()` statements appear here
3. **If Metro isn't running**, start it:
   ```bash
   npm start
   # or
   npx react-native start
   ```

### Option 2: Use React Native Log Command
For iOS device/simulator logs (includes native logs):

```bash
npx react-native log-ios
```

This shows logs from both JavaScript and native iOS code.

### Option 3: Use Xcode Console
If you're running from Xcode:
1. Open Xcode
2. Go to **View** → **Debug Area** → **Show Debug Area** (or press `Cmd+Shift+Y`)
3. Select the console tab at the bottom

### Option 4: Filter Logs in Terminal
If you want to see only your app's logs, you can filter:

```bash
# For iOS
npx react-native log-ios | grep -E "\[App\]|\[AuthProvider\]|\[ProfileScreen\]"

# Or use Metro bundler with filtering
npm start | grep -E "\[App\]|\[AuthProvider\]"
```

## Debugging Deep Links
To see deep link logs specifically, look for:
- `[App] 🔗 Deep link received:`
- `[App] getInitialURL() result:`
- `[App] Processing deep link:`
- `[App] ✅ Password reset deep link detected`

These will appear in the Metro bundler terminal.

