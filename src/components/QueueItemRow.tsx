import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Vibration,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Artwork } from './Artwork';
import type { Track } from '../context/AudioContext';
import { useTheme } from '../theme/useTheme';

export const QUEUE_ROW_HEIGHT = 60;

interface QueueItemRowProps {
  item: Track;
  index: number;
  totalCount: number;
  isDragging: boolean;
  onPress: () => void;
  onRemove: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (fromIndex: number, targetIndex: number) => void;
}

export const QueueItemRow: React.FC<QueueItemRowProps> = ({
  item,
  index,
  totalCount,
  isDragging,
  onPress,
  onRemove,
  onDragStart,
  onDragMove,
  onDragEnd,
}) => {
  const { colors } = useTheme();
  const swipeX = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;

  const indexRef = useRef(index);
  const totalCountRef = useRef(totalCount);
  const isDraggingRef = useRef(isDragging);
  const onRemoveRef = useRef(onRemove);
  const onDragStartRef = useRef(onDragStart);
  const onDragMoveRef = useRef(onDragMove);
  const onDragEndRef = useRef(onDragEnd);

  useEffect(() => {
    indexRef.current = index;
    totalCountRef.current = totalCount;
    isDraggingRef.current = isDragging;
    onRemoveRef.current = onRemove;
    onDragStartRef.current = onDragStart;
    onDragMoveRef.current = onDragMove;
    onDragEndRef.current = onDragEnd;
  }, [index, totalCount, isDragging, onRemove, onDragStart, onDragMove, onDragEnd]);

  useEffect(() => {
    swipeX.setValue(0);
    dragY.setValue(0);
  }, [item.id, index, swipeX, dragY]);

  const swipePanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        if (isDraggingRef.current) return false;
        return g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
      },
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (isDraggingRef.current) return false;
        return g.dx < -18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6;
      },
      onPanResponderMove: (_, g) => {
        if (g.dx < 0) {
          swipeX.setValue(Math.max(-160, g.dx));
        } else {
          swipeX.setValue(0);
        }
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx < -85 || g.vx < -0.55) {
          if (Platform.OS !== 'web') {
            Vibration.vibrate(12);
          }
          Animated.timing(swipeX, {
            toValue: -360,
            duration: 160,
            useNativeDriver: true,
          }).start(() => {
            onRemoveRef.current(indexRef.current);
          });
        } else {
          Animated.spring(swipeX, {
            toValue: 0,
            tension: 100,
            friction: 10,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(swipeX, {
          toValue: 0,
          tension: 100,
          friction: 10,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  const dragPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => totalCountRef.current > 1,
      onMoveShouldSetPanResponder: () => totalCountRef.current > 1,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (Platform.OS !== 'web') {
          Vibration.vibrate(10);
        }
        dragY.setValue(0);
        onDragStartRef.current(indexRef.current);
      },
      onPanResponderMove: (_, g) => {
        const minDy = -indexRef.current * QUEUE_ROW_HEIGHT;
        const maxDy = (totalCountRef.current - 1 - indexRef.current) * QUEUE_ROW_HEIGHT;
        const clamped = Math.max(minDy, Math.min(maxDy, g.dy));
        dragY.setValue(clamped);
        onDragMoveRef.current(clamped);
      },
      onPanResponderRelease: (_, g) => {
        const minDy = -indexRef.current * QUEUE_ROW_HEIGHT;
        const maxDy = (totalCountRef.current - 1 - indexRef.current) * QUEUE_ROW_HEIGHT;
        const clamped = Math.max(minDy, Math.min(maxDy, g.dy));
        const deltaRows = Math.round(clamped / QUEUE_ROW_HEIGHT);
        const targetIndex = Math.max(
          0,
          Math.min(totalCountRef.current - 1, indexRef.current + deltaRows)
        );
        dragY.setValue(0);
        onDragEndRef.current(indexRef.current, targetIndex);
      },
      onPanResponderTerminate: () => {
        dragY.setValue(0);
        onDragEndRef.current(indexRef.current, indexRef.current);
      },
    })
  ).current;

  const deleteBgOpacity = swipeX.interpolate({
    inputRange: [-100, -30, 0],
    outputRange: [1, 0.4, 0],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      style={[
        styles.outerWrapper,
        { borderBottomColor: colors.border },
        isDragging && [styles.draggingRow, { backgroundColor: colors.surfaceElevated }],
        {
          transform: [{ translateY: dragY }, { scale: isDragging ? 1.02 : 1 }],
          zIndex: isDragging ? 50 : 1,
        },
      ]}
    >
      {/* Red Swipe-to-Remove Background */}
      <Animated.View style={[styles.deleteBackdrop, { backgroundColor: colors.danger, opacity: deleteBgOpacity }]}>
        <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
        <Text style={styles.deleteBackdropText}>Remove</Text>
      </Animated.View>

      <Animated.View
        style={[
          styles.foregroundRow,
          { backgroundColor: colors.surface, transform: [{ translateX: swipeX }] },
        ]}
        {...swipePanResponder.panHandlers}
      >
        <TouchableOpacity
          style={styles.queueItemRow}
          activeOpacity={0.75}
          onPress={onPress}
        >
          <Artwork url={item.artworkUrl} size={42} style={styles.queueItemArt} />
          <View style={styles.queueItemInfo}>
            <Text style={[styles.queueItemTitle, { color: colors.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.queueItemArtist, { color: colors.textSecondary }]} numberOfLines={1}>
              {item.artist}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.actionsCol}>
          <TouchableOpacity
            onPress={() => onRemove(index)}
            style={styles.removeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 4 }}
            accessibilityLabel={`Remove ${item.title} from queue`}
          >
            <Ionicons name="close-circle-outline" size={19} color={colors.textMuted} />
          </TouchableOpacity>

          <View
            style={styles.dragHandle}
            {...dragPanResponder.panHandlers}
            accessibilityLabel={`Reorder ${item.title}`}
          >
            <Ionicons name="reorder-three-outline" size={22} color={colors.textSecondary} />
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    height: QUEUE_ROW_HEIGHT,
    position: 'relative',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
  },
  draggingRow: {
    backgroundColor: '#27272A',
    borderRadius: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FF453A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 18,
    gap: 6,
  },
  deleteBackdropText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  foregroundRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#121214',
    paddingRight: 2,
  },
  queueItemRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  queueItemArt: {
    borderRadius: 6,
  },
  queueItemInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  queueItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  queueItemArtist: {
    fontSize: 12,
    color: '#9E9EA4',
    marginTop: 2,
  },
  actionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  removeBtn: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
