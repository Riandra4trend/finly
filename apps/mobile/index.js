// App entry. The web Content-Security-Policy forbids eval, so zod is set to
// parse without compiling before any module builds a schema; then Expo Router
// starts the app as usual.
import './src/lib/zodConfig';
import 'expo-router/entry';
