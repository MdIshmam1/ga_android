/**
 * @format
 */

// Polyfill for crypto.getRandomValues() - MUST be imported before any code that uses uuid
import 'react-native-get-random-values';

// Polyfill for URL support in React Native (required for Supabase)
import 'react-native-url-polyfill/auto';

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
