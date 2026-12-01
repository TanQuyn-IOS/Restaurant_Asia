import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { logJson } from '@/services/logger';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';

interface RootErrorBoundaryProps {
  children: React.ReactNode;
}

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Error Boundary cấp gốc bảo vệ toàn bộ cây điều hướng khỏi màn hình trắng khi phát sinh ngoại lệ runtime.
 */
export class RootErrorBoundary extends React.Component<
  RootErrorBoundaryProps,
  RootErrorBoundaryState
> {
  constructor(props: RootErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra lỗi giao diện ngoài dự kiến.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logJson('ERROR', 'Unhandled React Native UI error captured by RootErrorBoundary', {
      message: error?.message,
      componentStack: info?.componentStack?.slice(0, 400),
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.screen} accessibilityRole="alert">
        <AppCard accentColor={colors.primary} style={styles.card}>
          <View style={styles.iconWrap}>
            <AlertTriangle size={28} color={colors.primary} />
          </View>
          <Text style={typography.h2}>Ứng dụng vừa gặp sự cố hiển thị</Text>
          <Text style={typography.small}>
            Dữ liệu phiên làm việc và đơn bàn trên máy chủ vẫn được giữ an toàn. Bạn hãy bấm nút bên
            dưới để tải lại màn hình.
          </Text>
          {this.state.errorMessage ? (
            <View style={styles.detailBox}>
              <Text style={[typography.caption, { color: colors.stServingInk }]} numberOfLines={3}>
                {this.state.errorMessage}
              </Text>
            </View>
          ) : null}
          <AppButton
            label="Khởi động lại màn hình"
            variant="primary"
            icon={<RotateCcw size={16} color={colors.white} />}
            onPress={this.handleReset}
            fullWidth
          />
        </AppCard>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
    justifyContent: 'center',
    padding: spacing[5],
  },
  card: {
    gap: spacing[3],
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: radius.xl,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
