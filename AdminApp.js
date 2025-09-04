// admin_app/AdminApp.js
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Provider as PaperProvider, DefaultTheme } from 'react-native-paper';
import { SafeAreaView, StatusBar } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import AdminHome from '../admin_app/AdminHome';
import AdminTeachers from '../admin_app/AdminTeachers';
import students from '../admin_app/students';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: '#0D47A1', background: '#F3F4F6' },
};

function AdminTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#0D47A1',
        tabBarStyle: { backgroundColor: '#fff' },
        tabBarIcon: ({ color, size }) => {
          const name = route.name === 'AdminHome' ? 'view-dashboard' : 'account-tie';
          return <MaterialCommunityIcons name={name} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="AdminHome" component={AdminHome} options={{ title: 'Dashboard' }} />
      <Tab.Screen name="AdminTeachers" component={AdminTeachers} options={{ title: 'Teachers' }} />
      <Tab.Screen name="students" component={students} options={{ title: 'Students' }} />
    </Tab.Navigator>
  );
}

export default function AdminApp() {
  return (
    <PaperProvider theme={theme}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <StatusBar barStyle="dark-content" backgroundColor={theme.colors.background} />
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="AdminTabs" component={AdminTabs} />
        </Stack.Navigator>
      </SafeAreaView>
    </PaperProvider>
  );
}
