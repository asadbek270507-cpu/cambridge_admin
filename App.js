// App.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { ActivityIndicator, View, Text, TextInput, TouchableOpacity } from 'react-native';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from './firebase';
import useIsAdmin from './hooks/useIsAdmin';
import AdminApp from './admin_app/AdminApp';

function LoginScreen() {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const submit = async () => {
    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      alert(e?.message || 'Login xato');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex:1, justifyContent:'center', padding:20, backgroundColor:'#F3F4F6' }}>
      <Text style={{ fontSize:22, fontWeight:'800', marginBottom:12 }}>Admin login</Text>
      <TextInput placeholder="email" autoCapitalize="none" value={email} onChangeText={setEmail}
        style={{ borderWidth:1, borderColor:'#ddd', padding:12, borderRadius:10, marginBottom:8, backgroundColor:'#fff' }} />
      <TextInput placeholder="parol" secureTextEntry value={password} onChangeText={setPassword}
        style={{ borderWidth:1, borderColor:'#ddd', padding:12, borderRadius:10, marginBottom:12, backgroundColor:'#fff' }} />
      <TouchableOpacity onPress={submit} style={{ backgroundColor:'#0D47A1', padding:14, borderRadius:10 }}>
        <Text style={{ color:'#fff', textAlign:'center', fontWeight:'700' }}>{loading ? '...' : 'Kirish'}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function App() {
  const [user, setUser] = React.useState(null);
  const [authReady, setAuthReady] = React.useState(false);
  const { isAdmin, loadingAdmin } = useIsAdmin();

  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); });
    return unsub;
  }, []);

  if (!authReady || loadingAdmin) {
    return (
      <View style={{ flex:1, alignItems:'center', justifyContent:'center', backgroundColor:'#F3F4F6' }}>
        <ActivityIndicator size="large" color="#0D47A1" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {!user ? <LoginScreen /> : (isAdmin ? <AdminApp /> : <View style={{flex:1,alignItems:'center',justifyContent:'center'}}><Text>Admin emas</Text></View>)}
    </NavigationContainer>
  );
}
