// admin_app/screens/AdminHome.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function AdminHome() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.h1}>Admin Dashboard</Text>
      <Text style={styles.p}>Bu yerda ko‘rsatkichlar / tezkor tugmalar bo‘ladi.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#F3F4F6', padding: 16, justifyContent: 'center' },
  h1: { fontSize: 22, fontWeight: '800', marginBottom: 8 },
  p: { color: '#374151' },
});
