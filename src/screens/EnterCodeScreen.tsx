import React, { useState, useEffect, useRef } from 'react';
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
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import { authService } from '../services/AuthService';
import { verificationCodeService, VerificationCodeType } from '../services/VerificationCodeService';
import { supabase } from '../services/supabase';

type EnterCodeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'EnterCode'>;
type EnterCodeScreenRouteProp = RouteProp<RootStackParamList, 'EnterCode'>;

const EnterCodeScreen: React.FC = () => {
  const navigation = useNavigation<EnterCodeScreenNavigationProp>();
  const route = useRoute<EnterCodeScreenRouteProp>();
  const email = route.params?.email || '';
  const type: VerificationCodeType = route.params?.type || 'password_reset';
  const password = route.params?.password; // Password for signing in after email verification
  
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [canResend, setCanResend] = useState(true);
  const codeInputRefs = useRef<(TextInput | null)[]>([]);
  const cooldownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Check resend cooldown on mount
    checkResendStatus();
    
    return () => {
      if (cooldownIntervalRef.current) {
        clearInterval(cooldownIntervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Update cooldown timer
    if (resendCooldown > 0) {
      cooldownIntervalRef.current = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            checkResendStatus();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (cooldownIntervalRef.current) {
        clearInterval(cooldownIntervalRef.current);
        cooldownIntervalRef.current = null;
      }
    }

    return () => {
      if (cooldownIntervalRef.current) {
        clearInterval(cooldownIntervalRef.current);
      }
    };
  }, [resendCooldown]);

  const checkResendStatus = async () => {
    const resendCheck = await verificationCodeService.canResend(email, type);
    setCanResend(resendCheck.canResend);
    if (resendCheck.secondsRemaining) {
      setResendCooldown(resendCheck.secondsRemaining);
    }
  };

  const handleCodeChange = (value: string, index: number) => {
    // Only allow digits
    const digit = value.replace(/[^0-9]/g, '');
    if (digit.length > 1) {
      // If pasting multiple digits, distribute them
      const digits = digit.split('').slice(0, 6);
      const newCode = [...code];
      digits.forEach((d, i) => {
        if (index + i < 6) {
          newCode[index + i] = d;
        }
      });
      setCode(newCode);
      // Focus on the last filled input or next empty one
      const nextIndex = Math.min(index + digits.length, 5);
      codeInputRefs.current[nextIndex]?.focus();
    } else {
      const newCode = [...code];
      newCode[index] = digit;
      setCode(newCode);
      
      // Auto-focus next input
      if (digit && index < 5) {
        codeInputRefs.current[index + 1]?.focus();
      }
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !code[index] && index > 0) {
      // Move to previous input on backspace
      codeInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const codeString = code.join('');
    
    if (codeString.length !== 6) {
      Alert.alert('Error', 'Please enter the complete 6-digit code');
      return;
    }

    setLoading(true);

    try {
      if (type === 'password_reset') {
        // Verify code for password reset
        const verifyResult = await authService.verifyPasswordResetCode(email, codeString);
        
        if (verifyResult.success) {
          // Navigate to set new password screen
          navigation.navigate('SetNewPassword', {
            email,
            code: codeString,
          });
        } else {
          Alert.alert('Error', verifyResult.error || 'Invalid verification code');
        }
      } else if (type === 'email_verification') {
        // Verify code for email verification
        const verifyResult = await authService.verifyEmailVerificationCode(email, codeString);
        
        if (verifyResult.success) {
          // Email is now confirmed, sign the user in
          if (password) {
            // Sign in the user with their password
            console.log('[EnterCodeScreen] Signing in user after email verification...');
            const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
              email,
              password,
            });

            if (signInError) {
              console.error('[EnterCodeScreen] Error signing in after verification:', signInError);
              Alert.alert(
                'Email Verified',
                'Your email has been verified, but we couldn\'t sign you in automatically. Please sign in manually.',
                [
                  {
                    text: 'OK',
                    onPress: () => navigation.navigate('Login'),
                  },
                ]
              );
            } else if (signInData.session) {
              // Successfully signed in, mark email as verified in Supabase
              console.log('[EnterCodeScreen] Successfully signed in, marking email as verified...');
              const { data: { user } } = await supabase.auth.getUser();
              
              if (user) {
                // Update Supabase (single source of truth)
                const { error: updateError } = await supabase
                  .from('users')
                  .update({ email_verified: true })
                  .eq('id', user.id);

                if (updateError) {
                  console.error('[EnterCodeScreen] Error updating email_verified:', updateError);
                  // Continue anyway - user is signed in
                } else {
                  console.log('[EnterCodeScreen] Email marked as verified in database');
                }
              }
              
              // Navigate to main tabs using reset to prevent back navigation
              console.log('[EnterCodeScreen] Navigating to MainTabs');
              navigation.reset({
                index: 0,
                routes: [{ name: 'MainTabs' }],
              });
            }
          } else {
            // No password provided, check if session exists
            const { data: { session } } = await supabase.auth.getSession();
            
            if (session) {
              // User has a session, mark email as verified and navigate to main tabs
              console.log('[EnterCodeScreen] Session exists, marking email as verified...');
              const { data: { user } } = await supabase.auth.getUser();
              
              if (user) {
                // Update Supabase (single source of truth)
                const { error: updateError } = await supabase
                  .from('users')
                  .update({ email_verified: true })
                  .eq('id', user.id);

                if (updateError) {
                  console.error('[EnterCodeScreen] Error updating email_verified:', updateError);
                  // Continue anyway - user has session
                } else {
                  console.log('[EnterCodeScreen] Email marked as verified in database');
                }
              }
              
              // Navigate to main tabs using reset to prevent back navigation
              navigation.reset({
                index: 0,
                routes: [{ name: 'MainTabs' }],
              });
            } else {
              // No session and no password, navigate to login
          Alert.alert(
            'Success',
            'Email verified successfully! You can now log in.',
            [
              {
                text: 'OK',
                onPress: () => navigation.navigate('Login'),
              },
            ]
          );
            }
          }
        } else {
          Alert.alert('Error', verifyResult.error || 'Invalid verification code');
        }
      }
    } catch (error: any) {
      console.error('[EnterCodeScreen] Verify error:', error);
      Alert.alert('Error', 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) {
      return;
    }

    setLoading(true);

    try {
      if (type === 'password_reset') {
        const result = await authService.requestPasswordResetCode(email);
        if (result.success) {
          Alert.alert('Success', 'A new verification code has been sent to your email');
          await checkResendStatus();
        } else {
          Alert.alert('Error', result.error || 'Failed to resend code');
        }
      } else if (type === 'email_verification') {
        const result = await authService.resendVerificationEmail(email);
        if (result.success) {
          Alert.alert('Success', 'A new verification code has been sent to your email');
          await checkResendStatus();
        } else {
          if (result.secondsRemaining) {
            setResendCooldown(result.secondsRemaining);
            setCanResend(false);
          }
          Alert.alert('Error', result.error || 'Failed to resend code');
        }
      }
    } catch (error: any) {
      console.error('[EnterCodeScreen] Resend error:', error);
      Alert.alert('Error', 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const navigateBack = () => {
    if (type === 'password_reset') {
      navigation.navigate('ForgotPassword');
    } else {
      navigation.navigate('SignUp');
    }
  };

  return (
    <GradientBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          
          <View style={styles.content}>
            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={navigateBack}
                style={styles.backButton}
              >
                <Ionicons name="arrow-back" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
              <Ionicons 
                name={type === 'password_reset' ? 'lock-closed' : 'mail'} 
                size={64} 
                color={UI_COLORS.PRIMARY} 
              />
              <Text style={styles.title}>
                {type === 'password_reset' ? 'Reset Password' : 'Verify Email'}
              </Text>
              <Text style={styles.subtitle}>
                Enter the 6-digit code sent to
              </Text>
              <Text style={styles.emailText}>{email}</Text>
            </View>

            {/* Code Input */}
            <View style={styles.codeContainer}>
              {code.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => (codeInputRefs.current[index] = ref)}
                  style={styles.codeInput}
                  value={digit}
                  onChangeText={(value) => handleCodeChange(value, index)}
                  onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  editable={!loading}
                />
              ))}
            </View>

            {/* Verify Button */}
            <TouchableOpacity
              style={[styles.verifyButton, loading && styles.verifyButtonDisabled]}
              onPress={handleVerify}
              disabled={loading || code.join('').length !== 6}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.verifyButtonText}>Verify</Text>
              )}
            </TouchableOpacity>

            {/* Resend Code */}
            <View style={styles.resendContainer}>
              <Text style={styles.resendText}>Didn't receive the code?</Text>
              <TouchableOpacity
                onPress={handleResend}
                disabled={!canResend || loading}
                style={styles.resendButton}
              >
                <Text style={[styles.resendButtonText, (!canResend || loading) && styles.resendButtonTextDisabled]}>
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </Text>
              </TouchableOpacity>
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
  backButton: {
    position: 'absolute',
    left: 0,
    top: 0,
    padding: 8,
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
    textAlign: 'center',
    marginTop: 8,
  },
  emailText: {
    fontSize: 16,
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
    marginTop: 4,
  },
  codeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
    paddingHorizontal: 20,
  },
  codeInput: {
    width: 50,
    height: 60,
    borderWidth: 2,
    borderColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    backgroundColor: 'white',
  },
  verifyButton: {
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
  verifyButtonDisabled: {
    opacity: 0.6,
  },
  verifyButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
  resendContainer: {
    alignItems: 'center',
  },
  resendText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    marginBottom: 8,
  },
  resendButton: {
    padding: 8,
  },
  resendButtonText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  resendButtonTextDisabled: {
    opacity: 0.5,
  },
});

export default EnterCodeScreen;


