import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Modal, RefreshControl, Alert } from 'react-native';
import CartItemCard from '../components/common/CartItemCard';
import CustomHeader from '../components/common/CustomHeader';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { ShoppingBag01Icon } from '@hugeicons/core-free-icons';
import Button from '../components/common/Button';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useCart } from '../context/CartContext';
import { wp, hp } from '../utils/responsiveConfig';
import { isSmallScreen, isMediumScreen, isLargeScreen, isShortScreen, isTallScreen, getResponsiveSpacing, getResponsiveFontSize } from '../utils/responsive';
import ScreenLoader from '../components/common/ScreenLoader';
import Toast from 'react-native-toast-message';
import { useLoginPrompt } from '../hooks/useLoginPrompt';

const Cart = () => {
  const navigation = useNavigation<any>();
  const { cartItems, removeFromCart, getTotalQuantity, getTotalWeight, checkout, refreshCart } = useCart() as any;
  const [modalVisible, setModalVisible] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderResult, setOrderResult] = useState<{ success: boolean; message: string; orderIds?: number[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const isFocused = useIsFocused();
  const { isLoggedIn, checkLoginStatus } = useLoginPrompt();


  // Check if user is logged in whenever screen comes into focus
  useEffect(() => {
    if (isFocused) {
      checkLoginStatus();
    }
  }, [isFocused]);

  // Cart data is managed by CartContext, no need for useRealtimeData

  // Handle real-time cart updates from socket events
  const handleRealTimeCartUpdate = (updateData: any) => {

    const { action, cartItem, timestamp } = updateData;

    switch (action) {
      case 'item-added':
        // Refresh cart silently
        refreshCart();
        break;

      case 'item-updated':
        // Refresh cart silently
        refreshCart();
        break;

      case 'item-removed':
        // Refresh cart silently
        refreshCart();
        break;

      case 'cart-cleared':
        // Refresh cart silently
        refreshCart();
        break;

      default:
    }
  };

  // Listen for real-time cart updates
  useEffect(() => {
    // Import SocketService dynamically to avoid circular dependencies
    const setupRealTimeUpdates = async () => {
      try {
        const SocketService = require('../services/SocketService').default;

        // Listen for user-specific cart updates only
        const cartItemAddedListenerId = SocketService.addEventListener('cart-item-added', handleRealTimeCartUpdate);
        const cartItemUpdatedListenerId = SocketService.addEventListener('cart-item-updated', handleRealTimeCartUpdate);
        const cartItemRemovedListenerId = SocketService.addEventListener('cart-item-removed', handleRealTimeCartUpdate);
        const cartClearedListenerId = SocketService.addEventListener('cart-cleared', handleRealTimeCartUpdate);

        // Cleanup listeners on unmount
        return () => {
          SocketService.removeEventListener('cart-item-added', cartItemAddedListenerId);
          SocketService.removeEventListener('cart-item-updated', cartItemUpdatedListenerId);
          SocketService.removeEventListener('cart-item-removed', cartItemRemovedListenerId);
          SocketService.removeEventListener('cart-cleared', cartClearedListenerId);
        };
      } catch (error) {
        console.error('[Cart] Error setting up real-time updates:', error);
      }
    };

    const cleanup = setupRealTimeUpdates();
    return () => {
      cleanup.then(cleanupFn => cleanupFn && cleanupFn());
    };
  }, []);

  // Handle pull-to-refresh
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshCart();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Refresh Failed',
        text2: 'Could not update cart',
        position: 'top',
        visibilityTime: 2000
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await removeFromCart(id);
    } catch (error) {
      console.error('[Cart] Error removing item:', error);
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: 'Failed to remove item from cart',
        position: 'top',
        visibilityTime: 2000
      });
    }
  };

  const handleCheckout = async () => {
    try {
      setIsProcessing(true);

      // Call the checkout function from CartContext
      const result = await checkout();

      setOrderResult(result);

      if (result.success) {
        setModalVisible(true);

      } else if (result.code === 'BUSINESS_NOT_APPROVED') {
        // Account still pending admin approval — explain clearly. The cart is
        // preserved so they can order once approved.
        Alert.alert(
          'Account Pending Approval',
          result.message ||
            "Your business account is pending approval. You'll be able to place orders once an admin approves your account.",
          [{ text: 'OK' }]
        );
      } else {
        // Show error message
        console.error('[Cart] Checkout failed:', result.message);
        Toast.show({
          type: 'error',
          text1: 'Checkout Failed',
          text2: result.message,
          position: 'top',
          visibilityTime: 3000
        });
      }
    } catch (error) {
      console.error('[Cart] Checkout error:', error);
      setOrderResult({ success: false, message: 'An unexpected error occurred' });
      Toast.show({
        type: 'error',
        text1: 'Checkout Error',
        text2: 'An unexpected error occurred during checkout',
        position: 'top',
        visibilityTime: 3000
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    // Navigate back to home screen after successful order
    navigation.navigate('Home' as never);
  };

  // Show loading state while cart is being fetched (if needed)
  // Cart data is managed by CartContext, so we don't need separate loading state

  if (isLoggedIn !== true) {
    return (
      <View style={styles.container}>
        <CustomHeader title="My Cart" showCart={false} />
        {isLoggedIn === false && (
          <View style={styles.guestGate}>
            <Text style={styles.guestTitle}>Sign in to view your cart</Text>
            <Text style={styles.guestText}>Log in or register to manage your cart and place an order.</Text>
            <Button title="Login" onPress={() => navigation.navigate('Login')} />
            <Button title="Register" onPress={() => navigation.navigate('Register')} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CustomHeader title="My Cart" showCart={false} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {cartItems.length === 0 ? (
          <View style={styles.emptyCartContainer}>
            <View style={styles.emptyIconCircle}>
              <HugeiconsIcon icon={ShoppingBag01Icon} size={46} color="#C09E83" strokeWidth={1.8} />
            </View>
            <Text style={styles.emptyCartText}>Your cart is empty</Text>
            <Text style={styles.emptyCartSubtext}>Start shopping to add items to your cart</Text>
            <TouchableOpacity
              style={styles.shopNowButton}
              onPress={() => navigation.navigate('Collection' as never)}
            >
              <Text style={styles.shopNowButtonText}>Shop Now</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {cartItems.map((item: any) => {
              return (
                <CartItemCard
                  key={item.id}
                  image={item.image}
                  title={item.title}
                  subtitle={item.subtitle}
                  gWeight={item.gWeight}
                  nWeight={item.nWeight}
                  quantity={item.quantity}
                  onRemove={() => handleRemove(item.id)}
                  showRemarkAndAmount={false}
                />
              );
            })}
            <View style={styles.summaryDivider} />
            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total Quantity</Text>
                <Text style={styles.summaryValue}>{getTotalQuantity()} items</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total N.W</Text>
                <Text style={styles.summaryValue}>{getTotalWeight()}g</Text>
              </View>
            </View>

            {/* Checkout Button */}
            <View style={styles.checkoutContainer}>
              <Button
                title={isProcessing ? "Processing..." : "Checkout"}
                onPress={handleCheckout}
                disabled={isProcessing || cartItems.length === 0}
                style={styles.checkoutButton}
                textStyle={styles.checkoutButtonText}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* Success Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={handleCloseModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.successIcon}><Text style={styles.successIconText}>✓</Text></View>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Order placed</Text>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.modalMessage}>
                Your order is confirmed. You can track its progress in My Orders.
              </Text>
              {orderResult?.orderIds && (
                <View style={styles.orderIdsContainer}>
                  <Text style={styles.orderIdsTitle}>Order IDs:</Text>
                  {orderResult.orderIds.map((orderId, index) => (
                    <Text key={index} style={styles.orderId}>#{orderId}</Text>
                  ))}
                </View>
              )}
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => { setModalVisible(false); navigation.navigate('Orders'); }}
              >
                <Text style={styles.modalButtonText}>View My Orders</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSecondaryButton} onPress={handleCloseModal}>
                <Text style={styles.modalSecondaryText}>Continue shopping</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>


    </View>
  );
};

const styles = StyleSheet.create({
  guestGate: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  guestTitle: { fontSize: 21, fontWeight: '700', color: '#5D0829', textAlign: 'center', marginBottom: 10 },
  guestText: { fontSize: 14, color: '#7a6a70', textAlign: 'center', marginBottom: 24 },
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: 0,
  },
  scrollContent: {
    paddingVertical: getResponsiveSpacing(16, 20, 24),
  },
  emptyCartContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(80, 100, 120),
  },
  emptyCartText: {
    fontSize: getResponsiveFontSize(16, 18, 20),
    color: '#6B1839',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  emptyCartSubtext: {
    fontSize: getResponsiveFontSize(14, 16, 18),
    color: '#6B1839',
    textAlign: 'center',
    marginTop: getResponsiveSpacing(10, 12, 14),
  },
  shopNowButton: {
    backgroundColor: '#6B1839',
    paddingHorizontal: getResponsiveSpacing(20, 24, 28),
    paddingVertical: getResponsiveSpacing(8, 10, 12),
    borderRadius: getResponsiveSpacing(20, 25, 30),
    marginTop: getResponsiveSpacing(20, 24, 28),
  },
  shopNowButtonText: {
    color: '#FCE2BF',
    fontSize: getResponsiveFontSize(14, 16, 18),
    fontWeight: 'bold',
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(80, 100, 120),
  },
  loadingText: {
    fontSize: getResponsiveFontSize(16, 18, 20),
    color: '#6B1839',
    fontWeight: 'bold',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(80, 100, 120),
  },
  errorText: {
    fontSize: getResponsiveFontSize(16, 18, 20),
    color: '#6B1839',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#6B1839',
    paddingHorizontal: getResponsiveSpacing(20, 24, 28),
    paddingVertical: getResponsiveSpacing(8, 10, 12),
    borderRadius: getResponsiveSpacing(20, 25, 30),
    marginTop: getResponsiveSpacing(20, 24, 28),
  },
  retryButtonText: {
    color: '#FCE2BF',
    fontSize: getResponsiveFontSize(14, 16, 18),
    fontWeight: 'bold',
    textAlign: 'center',
  },
  summaryDivider: {
    borderStyle: 'dashed',
    borderTopWidth: 1.5,
    borderColor: '#5D0829',
    marginVertical: getResponsiveSpacing(24, 30, 36),
    width: '80%',
    alignSelf: 'center',
  },
  summaryBox: {
    marginHorizontal: getResponsiveSpacing(20, 24, 28),
    marginBottom: getResponsiveSpacing(16, 20, 24),
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE3D3',
    paddingVertical: getResponsiveSpacing(12, 14, 16),
    paddingHorizontal: getResponsiveSpacing(14, 16, 18),
    shadowColor: '#5D0829',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  emptyIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#F9F2E7',
    borderWidth: 1,
    borderColor: '#EADBC8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyIconGlyph: {
    fontSize: 38,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: getResponsiveSpacing(6, 8, 10),
    paddingHorizontal: getResponsiveSpacing(12, 15, 18),
  },
  summaryLabel: {
    color: '#6B1839',
    fontSize: getResponsiveFontSize(13, 15, 17),
    fontWeight: 'bold',
  },
  summaryValue: {
    color: '#6B1839',
    fontSize: getResponsiveFontSize(13, 15, 17),
    fontWeight: 'bold',
  },
  checkoutContainer: {
    marginHorizontal: getResponsiveSpacing(20, 24, 28),
    marginBottom: getResponsiveSpacing(16, 20, 24),
  },
  checkoutButton: {
    backgroundColor: '#6B1839',
    paddingHorizontal: getResponsiveSpacing(20, 24, 28),
    paddingVertical: getResponsiveSpacing(8, 10, 12),
    borderRadius: getResponsiveSpacing(20, 25, 30),
  },
  checkoutButtonText: {
    color: '#FCE2BF',
    fontSize: getResponsiveFontSize(14, 16, 18),
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,4,15,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  successIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#E7F3EC', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  successIconText: { color: '#2F7D5B', fontSize: 38, fontWeight: '700' },
  modalHeader: {
    marginBottom: getResponsiveSpacing(10, 12, 14),
  },
  modalTitle: {
    color: '#5D0829',
    fontSize: getResponsiveFontSize(20, 24, 28),

    textAlign: 'center',
  },
  modalBody: {
    alignItems: 'center',
    width: '100%',
  },
  modalMessage: {
    color: '#7a6a70',
    fontSize: getResponsiveFontSize(14, 16, 18),

    textAlign: 'center',
    marginBottom: getResponsiveSpacing(10, 12, 14),
  },
  orderIdsContainer: {
    marginBottom: getResponsiveSpacing(10, 12, 14),
  },
  orderIdsTitle: {
    color: '#5D0829',
    fontSize: getResponsiveFontSize(14, 16, 18),

    textAlign: 'center',
    marginBottom: getResponsiveSpacing(5, 6, 7),
  },
  orderId: {
    color: '#5D0829',
    fontSize: getResponsiveFontSize(12, 14, 16),

    textAlign: 'center',
  },
  modalButton: {
    backgroundColor: '#5D0829',
    width: '100%',
    paddingHorizontal: getResponsiveSpacing(20, 24, 28),
    paddingVertical: getResponsiveSpacing(8, 10, 12),
    borderRadius: getResponsiveSpacing(20, 25, 30),
  },
  modalButtonText: {
    color: '#fff',
    fontSize: getResponsiveFontSize(14, 16, 18),
    fontWeight: 'bold',
    textAlign: 'center',
  },
  modalSecondaryButton: { paddingVertical: 14, marginTop: 8 },
  modalSecondaryText: { color: '#5D0829', fontSize: 15, fontWeight: '600' },
});

export default Cart;
