import { useState } from 'react';
import { KeyboardAvoidingView, Text, View } from 'react-native';
import { useAuth } from '../src/auth';
import { Button, Card, Field, Muted, Screen, colors } from '../src/ui';

function friendlyError(e: any): string {
  const code: string = e?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return 'Wrong email or password.';
  if (code.includes('email-already-in-use')) return 'An account with this email already exists. Sign in instead.';
  if (code.includes('weak-password')) return 'Use a password with at least 8 characters.';
  if (code.includes('invalid-email')) return 'That email address looks wrong.';
  if (code.includes('network')) return 'No internet connection.';
  return e?.message ?? 'Something went wrong.';
}

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (mode === 'signup' && password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await (mode === 'signin' ? signIn(email, password) : signUp(email, password));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen style={{ justifyContent: 'center' }}>
      <KeyboardAvoidingView behavior="height">
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          <Text style={{ fontSize: 36, fontWeight: '800', color: colors.primary }}>KIDMO</Text>
          <Muted>Keep your child safe online and on the go</Muted>
        </View>
        <Card>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          {error ? <Text style={{ color: colors.danger, marginBottom: 8 }}>{error}</Text> : null}
          <Button title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} disabled={!email || !password} />
          <Button
            kind="secondary"
            title={mode === 'signin' ? 'New here? Create an account' : 'Have an account? Sign in'}
            onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
          />
        </Card>
      </KeyboardAvoidingView>
    </Screen>
  );
}
