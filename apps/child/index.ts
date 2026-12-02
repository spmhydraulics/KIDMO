// Background tasks must be defined at module scope, before the app renders,
// so Android can run them headless (app closed).
import './src/tasks';
import 'expo-router/entry';
