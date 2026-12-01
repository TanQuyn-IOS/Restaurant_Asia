import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ArrowLeft, Camera, QrCode, Search } from 'lucide-react-native';
import { resolveTableFromQrInput } from '@/domain/qrParser';
import { getTableStatusLabel } from '@/domain/businessRules';
import { useMobileStore } from '@/store/useMobileStore';
import { safeGoBack } from '@/services/navigation';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

export default function QrScanScreen() {
  const router = useRouter();
  const authUser = useMobileStore((s) => s.authUser);
  const tables = useMobileStore((s) => s.snapshot.tbl_ban);
  const areas = useMobileStore((s) => s.snapshot.tbl_khu_vuc);
  const setQrLockedTableId = useMobileStore((s) => s.setQrLockedTableId);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [scannedOnce, setScannedOnce] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visibleTables = useMemo(
    () => (areaFilter === 'ALL' ? tables : tables.filter((b) => b.ma_khu_vuc === areaFilter)),
    [tables, areaFilter],
  );

  const areaFilterGroups = useMemo(
    () => [
      {
        id: 'scan-area',
        label: 'Khu vực bàn',
        value: areaFilter,
        defaultValue: 'ALL',
        onChange: setAreaFilter,
        options: [
          { value: 'ALL', label: 'Tất cả khu vực', badgeText: `${tables.length} bàn` },
          ...areas.map((kv) => ({
            value: kv.ma_khu_vuc,
            label: kv.ten_khu_vuc.split('(')[0].trim(),
            badgeText: `${tables.filter((b) => b.ma_khu_vuc === kv.ma_khu_vuc).length} bàn`,
          })),
        ],
      },
    ],
    [areaFilter, areas, tables],
  );

  const enterTablePortal = (rawInput: string) => {
    setErrorMsg(null);
    const parsed = resolveTableFromQrInput(tables, rawInput);
    if (!parsed.ok) {
      setErrorMsg(parsed.message);
      setScannedOnce(false);
      return;
    }

    setQrLockedTableId(parsed.table.ma_ban);
    router.replace(`/(qr)/${encodeURIComponent(parsed.table.ma_ban)}`);
  };

  const handleEnableCamera = async () => {
    setErrorMsg(null);
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setErrorMsg(
          'Ứng dụng chưa được cấp quyền Camera. Bạn vẫn có thể nhập mã bàn hoặc chọn bàn ở danh sách bên dưới.',
        );
        return;
      }
    }
    setScannedOnce(false);
    setCameraEnabled(true);
  };

  return (
    <ScrollView
      nestedScrollEnabled
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        onPress={() => safeGoBack(router, authUser ? '/(staff)/profile' : '/')}
        style={styles.backBtn}
      >
        <ArrowLeft size={20} color={colors.ink} />
        <Text style={typography.smallMedium}>Quay lại</Text>
      </Pressable>

      <View style={styles.header}>
        <Text style={typography.h1}>Quét mã QR bàn ăn</Text>
        <Text style={[typography.small, { color: colors.inkMuted }]}>
          Hướng camera vào mã QR cố định đặt trên bàn hoặc nhập mã bàn thủ công để bắt đầu gọi món.
        </Text>
      </View>

      {/* Khung Camera quét QR */}
      <AppCard style={styles.cameraCard}>
        {cameraEnabled && permission?.granted ? (
          <View style={styles.cameraFrame}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (scannedOnce || !data) return;
                setScannedOnce(true);
                setCameraEnabled(false);
                enterTablePortal(data);
              }}
            />
            <View style={styles.reticle} />
            <Pressable
              onPress={() => setCameraEnabled(false)}
              style={styles.closeCamBtn}
            >
              <Text style={[typography.captionBold, { color: colors.white }]}>Tắt Camera</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraPlaceholder}>
            <View style={styles.qrIconCircle}>
              <QrCode size={32} color={colors.primary} />
            </View>
            <Text style={typography.h3}>Quét QR tại bàn</Text>
            <Text style={[typography.caption, styles.centerText]}>
              Hỗ trợ mã QR chuẩn AC-RMS (vd: QR-ACRMS-B101) và đường dẫn /qr/:maBan
            </Text>
            <AppButton
              label="Mở Camera quét mã QR"
              icon={<Camera size={16} color={colors.white} />}
              onPress={handleEnableCamera}
              fullWidth
            />
          </View>
        )}
      </AppCard>

      {/* Nhập mã bàn thủ công */}
      <AppCard style={styles.manualCard}>
        <Text style={typography.smallBold}>Hoặc nhập mã bàn thủ công</Text>
        <View style={styles.manualRow}>
          <TextInput
            value={manualCode}
            onChangeText={setManualCode}
            placeholder="Nhập mã bàn (vd: B-101, VIP-01)"
            placeholderTextColor={colors.inkFaint}
            autoCapitalize="characters"
            returnKeyType="go"
            onSubmitEditing={() => enterTablePortal(manualCode)}
            style={styles.input}
          />
          <AppButton
            label="Vào bàn"
            compact
            icon={<Search size={15} color={colors.white} />}
            onPress={() => enterTablePortal(manualCode)}
          />
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
          </View>
        ) : null}
      </AppCard>

      {/* Chọn nhanh bàn đang có từ máy chủ */}
      <AppCard warm style={styles.quickCard}>
        <View style={styles.quickHeader}>
          <Text style={[typography.smallBold, { flex: 1 }]}>
            Chọn nhanh bàn (hỗ trợ demo & máy ảo)
          </Text>
          {tables.length === 0 ? (
            <Pressable onPress={() => refreshStateFromServer(false)}>
              <Text style={[typography.captionBold, { color: colors.primary }]}>Tải lại bàn</Text>
            </Pressable>
          ) : null}
        </View>

        {areas.length > 0 ? (
          <FilterSelectPanel
            summaryPrefix="Lọc khu vực bàn"
            groups={areaFilterGroups}
            resultCountLabel={`${visibleTables.length} bàn`}
            onResetAll={() => setAreaFilter('ALL')}
          />
        ) : null}

        <ScrollableFrame
          title="DANH SÁCH BÀN"
          itemCount={visibleTables.length}
          maxHeight={280}
          contentGap={spacing[2]}
          contentPadding={spacing[2]}
        >
          {visibleTables.map((b) => {
            const tone =
              b.trang_thai_ban === 'DangPhucVu'
                ? 'serving'
                : b.trang_thai_ban === 'Trong'
                  ? 'empty'
                  : b.trang_thai_ban === 'DaDat'
                    ? 'booked'
                    : 'billing';
            return (
              <Pressable
                key={b.ma_ban}
                onPress={() => enterTablePortal(b.ma_ban)}
                style={styles.tableRow}
              >
                <View style={{ flex: 1, minWidth: 0, marginRight: spacing[2] }}>
                  <Text style={typography.smallBold}>
                    {b.ten_ban} ({b.ma_ban})
                  </Text>
                  <Text style={typography.caption}>
                    Mã QR: {b.ma_qr_code} · {b.so_ghe} ghế
                  </Text>
                </View>
                <StatusBadge label={getTableStatusLabel(b.trang_thai_ban)} tone={tone} />
              </Pressable>
            );
          })}
        </ScrollableFrame>
      </AppCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    padding: spacing[5],
    paddingBottom: spacing[10],
    gap: spacing[4],
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    alignSelf: 'flex-start',
  },
  header: {
    gap: spacing[1],
  },
  cameraCard: {
    padding: spacing[3],
  },
  cameraFrame: {
    height: 280,
    borderRadius: radius.lg,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  reticle: {
    width: 180,
    height: 180,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.goldBright,
  },
  closeCamBtn: {
    position: 'absolute',
    bottom: spacing[3],
    backgroundColor: colors.chrome,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
  },
  cameraPlaceholder: {
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
  },
  qrIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  manualCard: {
    gap: spacing[3],
  },
  manualRow: {
    flexDirection: 'row',
    gap: spacing[2],
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.stServing,
    padding: spacing[3],
  },
  quickCard: {
    gap: spacing[3],
  },
  quickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tableList: {
    gap: spacing[2],
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    minHeight: touchTarget.minHeight,
  },
});
