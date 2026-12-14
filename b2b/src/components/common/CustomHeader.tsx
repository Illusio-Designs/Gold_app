import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets, initialWindowMetrics } from 'react-native-safe-area-context';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { ShoppingBag03Icon, Notification03Icon } from '@hugeicons/core-free-icons';
import { useCart } from '../../context/CartContext';
import { useNotifications } from '../../context/NotificationContext';
import FocusAwareStatusBar from './FocusAwareStatusBar';

type RightAction = {
  icon: any;            // require(...) image source
  onPress: () => void;
};

interface CustomHeaderProps {
  title: string;
  onBack?: () => void;
  showBack?: boolean;           // hide the back arrow (tab-root screens)
  showCart?: boolean;           // show the cart icon on the right (default true)
  showBell?: boolean;           // show the notifications bell (default true)
  rightActions?: RightAction[]; // optional cream icons on the right
}

// T2 · Maroon curved app-bar — a bold, premium header used on every page:
// a maroon gradient bar with a curved bottom, cream centered Glorify title,
// a cream back arrow and optional cream action icons. Sits below the status
// row (screens keep their existing top padding as the safe-area gap).
const CustomHeader: React.FC<CustomHeaderProps> = ({
  title,
  onBack,
  showBack = true,
  showCart = true,
  showBell = true,
  rightActions = [],
}) => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  // On iOS the bottom-tab scenes hand this header a top inset of ~0 (the tab
  // navigator absorbs the notch), so paddingTop:insets.top left a white strip
  // above the maroon bar on tab-root screens (Orders/Collection/Custom/Profile)
  // — while pushed screens got the real inset and looked correct. Home only
  // hid the bug because its bar is white. initialWindowMetrics holds the REAL
  // device inset (a global native constant, never zeroed inside a tab scene),
  // so take the larger of the two: fills the notch with maroon everywhere, and
  // stays correct on pushed screens where insets.top is already full.
  const topInset = Math.max(insets.top, initialWindowMetrics?.insets?.top ?? 0);
  const { getTotalQuantity } = useCart();
  const cartCount = typeof getTotalQuantity === 'function' ? getTotalQuantity() : 0;
  const { unreadCount } = useNotifications();

  return (
    // Plain View with a SOLID maroon background — identical approach to the
    // headers that render correctly (ProductDetail's pdHeader, Home's topBar).
    // A previous LinearGradient container did NOT expand to fit its children on
    // iOS, so it collapsed to a thin band and the title/icons were clipped —
    // hence the "short empty maroon strip" on Orders/Collection/Custom/Profile.
    // paddingTop fills the notch/status-bar area; the row sits just below it.
    <View style={[styles.bar, { paddingTop: topInset + 8 }]}>
      {/* Light battery/clock icons so they stay visible on the maroon bar */}
      <FocusAwareStatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <View style={styles.row}>
        {showBack ? (
          <TouchableOpacity
            testID="header-back"
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack || (() => (navigation as any).goBack())}
            style={styles.side}
          >
            <Image source={require('../../assets/img/common/backarrow.png')} style={styles.backArrow} />
          </TouchableOpacity>
        ) : (
          <View style={styles.side} />
        )}

        <Text style={styles.title} numberOfLines={1}>{title}</Text>

        <View style={styles.rightSide}>
          {rightActions.map((action, i) => (
            <TouchableOpacity key={i} onPress={action.onPress} style={styles.actionBtn}>
              <Image source={action.icon} style={styles.actionIcon} />
            </TouchableOpacity>
          ))}
          {showBell ? (
            <TouchableOpacity testID="header-notifications" accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => (navigation as any).navigate('Notifications')} style={styles.actionBtn}>
              <HugeiconsIcon icon={Notification03Icon} size={22} color="#FCE2BF" strokeWidth={1.8} />
              {unreadCount > 0 ? (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeTxt}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
          {showCart ? (
            <TouchableOpacity testID="header-cart" accessibilityRole="button" accessibilityLabel="Cart" onPress={() => (navigation as any).navigate('Cart')} style={styles.actionBtn}>
              <HugeiconsIcon icon={ShoppingBag03Icon} size={22} color="#FCE2BF" strokeWidth={1.8} />
              {cartCount > 0 ? (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeTxt}>{cartCount > 9 ? '9+' : cartCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#5D0829',
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    // soft drop shadow under the bar
    shadowColor: '#5D0829',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  side: {
    width: 56,
    height: 40,
    justifyContent: 'center',
  },
  rightSide: {
    minWidth: 56,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#C0392B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#5D0829',
  },
  cartBadgeTxt: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  backArrow: {
    width: 24,
    height: 24,
    resizeMode: 'contain',
    tintColor: '#FCE2BF',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    color: '#FCE2BF',
    fontSize: 20,
    fontWeight: '700',

  },
  actionBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    marginLeft: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIcon: {
    width: 20,
    height: 20,
    resizeMode: 'contain',
    tintColor: '#FCE2BF',
  },
});

export default CustomHeader;
