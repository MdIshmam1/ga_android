import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import { useAuth } from '../contexts/AuthContext';
import { useFocusEffect } from '@react-navigation/native';

type LoginScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Login'>;

const LoginScreen: React.FC = () => {
  const navigation = useNavigation<LoginScreenNavigationProp>();
  const { signIn, loading: authLoading, isAuthenticated } = useAuth();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Show loading state on the login screen while checking auth
  useEffect(() => {
    if (!authLoading) {
      setIsCheckingAuth(false);
    }
  }, [authLoading]);

  // Navigate when authenticated (separate effect to ensure it runs)
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      console.log('[LoginScreen] User authenticated, navigating to MainTabs');
      // Small delay to ensure navigation is ready
      const timer = setTimeout(() => {
        navigation.navigate('MainTabs');
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [authLoading, isAuthenticated, navigation]);

  const handleLogin = async () => {
    console.log('[LoginScreen] handleLogin called');
    
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter both email and password');
      return;
    }

    console.log('[LoginScreen] Email and password provided, starting login...');
    setIsLoggingIn(true);
    
    try {
      console.log('[LoginScreen] Calling signIn...');
      const result = await signIn(email.trim(), password);
      console.log('[LoginScreen] Login result received:', result.success, result.error);
      
      setIsLoggingIn(false);

      if (!result.success) {
        console.log('[LoginScreen] Login failed, showing alert');
        Alert.alert('Login Failed', result.error || 'Invalid email or password');
      } else {
        console.log('[LoginScreen] Login successful, checking auth state...');
        // Navigation should happen automatically via the useEffect that watches isAuthenticated
        // But also try direct navigation as fallback
        setTimeout(() => {
          console.log('[LoginScreen] Checking auth state after delay, isAuthenticated:', isAuthenticated);
          if (isAuthenticated) {
            console.log('[LoginScreen] User is authenticated, navigating...');
            navigation.navigate('MainTabs');
          } else {
            console.log('[LoginScreen] User not authenticated yet, waiting for state update...');
            // Try navigation anyway after a bit more delay
            setTimeout(() => {
              navigation.navigate('MainTabs');
            }, 1000);
          }
        }, 500);
      }
    } catch (error) {
      console.error('[LoginScreen] Login error caught:', error);
      setIsLoggingIn(false);
      Alert.alert('Error', 'An unexpected error occurred. Please check the console for details.');
    }
  };

  const navigateToSignUp = () => {
    navigation.navigate('SignUp');
  };

  // Show subtle loading indicator while checking auth
  if (isCheckingAuth) {
    return (
      <GradientBackground>
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          <View style={styles.content}>
            <View style={styles.header}>
              <Ionicons name="fitness" size={64} color={UI_COLORS.PRIMARY} />
              <Text style={styles.title}>Workout Tracker</Text>
              <ActivityIndicator size="small" color={UI_COLORS.PRIMARY} style={{ marginTop: 20 }} />
            </View>
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          
          <View style={styles.content}>
            {/* Logo/Title */}
            <View style={styles.header}>
              <Ionicons name="fitness" size={64} color={UI_COLORS.PRIMARY} />
              <Text style={styles.title}>Workout Tracker</Text>
              <Text style={styles.subtitle}>Sign in to continue</Text>
            </View>

            {/* Login Form */}
            <View style={styles.form}>
              {/* Email Input */}
              <View style={styles.inputContainer}>
                <Ionicons name="mail-outline" size={20} color={UI_COLORS.DARK} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  placeholderTextColor="#999"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {/* Password Input */}
              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color={UI_COLORS.DARK} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#999"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeIcon}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={UI_COLORS.DARK}
                  />
                </TouchableOpacity>
              </View>

              {/* Forgot Password */}
              <TouchableOpacity 
                style={styles.forgotPassword}
                onPress={() => navigation.navigate('ForgotPassword')}
              >
                <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
              </TouchableOpacity>

              {/* Login Button */}
              <TouchableOpacity
                style={[styles.loginButton, isLoggingIn && styles.loginButtonDisabled]}
                onPress={handleLogin}
                disabled={isLoggingIn}
                activeOpacity={0.8}
              >
                {isLoggingIn ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={styles.loginButtonText}>Sign In</Text>
                )}
              </TouchableOpacity>

              {/* Sign Up Link */}
              <View style={styles.signUpContainer}>
                <Text style={styles.signUpText}>Don't have an account? </Text>
                <TouchableOpacity onPress={navigateToSignUp}>
                  <Text style={styles.signUpLink}>Sign Up</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginTop: 16,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.7,
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    height: 50,
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  eyeIcon: {
    padding: 4,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 24,
  },
  forgotPasswordText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '500',
  },
  loginButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
  signUpContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  signUpText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
  },
  signUpLink: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
});

export default LoginScreen;

