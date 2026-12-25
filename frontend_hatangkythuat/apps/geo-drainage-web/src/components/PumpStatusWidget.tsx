'use client';
import React, { useState, useEffect, useRef } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import { pumpOperationLogApi } from '@/lib/services/drainageApi';

interface ActivePump {
  name: string;
  log_code?: string;
  drainage_asset?: string;
  start_datetime?: string;
  flow_rate_avg?: number;
  total_volume_pumped?: number;
  operator_name?: string;
}

export default function PumpStatusWidget() {
  const [pumps, setPumps] = useState<ActivePump[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchActivePumps = async () => {
    try {
      // Active pumps = logs with start but no end (still running)
      const result = await pumpOperationLogApi.list({
        fields: ['name', 'log_code', 'drainage_asset', 'start_datetime', 'flow_rate_avg', 'total_volume_pumped', 'operator_name'],
        filters: [['end_datetime', 'is', 'not set']],
        order_by: 'start_datetime desc',
        limit_page_length: 20,
      });
      setPumps(result);
      setLastUpdated(new Date());
    } catch (_) {
      // silently handle
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivePumps();
    intervalRef.current = setInterval(fetchActivePumps, 30000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  const formatDuration = (startDatetime?: string) => {
    if (!startDatetime) return '—';
    const diff = (Date.now() - new Date(startDatetime).getTime()) / 1000 / 60;
    if (diff < 60) return `${Math.round(diff)} phút`;
    return `${Math.round(diff / 60)} giờ ${Math.round(diff % 60)} phút`;
  };

  return (
    <Card>
      <CardHeader
        title={<Box display="flex" alignItems="center" gap={1}><i className="ri-water-flash-line" style={{ color: '#2196f3' }} /><span>Trạng thái bơm (đang vận hành)</span></Box>}
        action={
          <Box display="flex" alignItems="center" gap={1}>
            <Chip size="small" label={`${pumps.length} đang bơm`} color={pumps.length > 0 ? 'primary' : 'default'} />
            <Tooltip title={lastUpdated ? `Cập nhật lần cuối: ${lastUpdated.toLocaleTimeString('vi-VN')}` : 'Đang tải...'}>
              <IconButton size="small" onClick={fetchActivePumps}><i className="ri-refresh-line" /></IconButton>
            </Tooltip>
          </Box>
        }
      />
      <Divider />
      <CardContent>
        {loading ? (
          <Grid container spacing={2}>{Array.from({ length: 3 }).map((_, i) => <Grid item xs={12} sm={4} key={i}><Skeleton variant="rectangular" height={100} /></Grid>)}</Grid>
        ) : pumps.length === 0 ? (
          <Box textAlign="center" py={3}><Typography color="text.secondary"><i className="ri-water-flash-line" style={{ fontSize: 24, opacity: 0.4 }} /></Typography><Typography color="text.secondary" variant="body2" mt={1}>Không có trạm bơm nào đang vận hành.</Typography></Box>
        ) : (
          <Grid container spacing={2}>
            {pumps.map(pump => (
              <Grid item xs={12} sm={6} md={4} key={pump.name}>
                <Card variant="outlined" sx={{ bgcolor: 'primary.50', borderColor: 'primary.main' }}>
                  <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                      <Typography variant="subtitle2" fontWeight="700">{pump.drainage_asset || pump.log_code}</Typography>
                      <Chip size="small" label="Đang bơm" color="primary" />
                    </Box>
                    <Box display="flex" gap={2} flexWrap="wrap">
                      <Box><Typography variant="caption" color="text.secondary">Lưu lượng TB</Typography><Typography variant="body2" fontWeight="600">{pump.flow_rate_avg != null ? `${pump.flow_rate_avg} m³/s` : '—'}</Typography></Box>
                      <Box><Typography variant="caption" color="text.secondary">Tổng thể tích</Typography><Typography variant="body2" fontWeight="600">{pump.total_volume_pumped != null ? `${pump.total_volume_pumped} m³` : '—'}</Typography></Box>
                      <Box><Typography variant="caption" color="text.secondary">Thời gian chạy</Typography><Typography variant="body2">{formatDuration(pump.start_datetime)}</Typography></Box>
                    </Box>
                    {pump.operator_name && <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>Người vận hành: {pump.operator_name}</Typography>}
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
        <Typography variant="caption" color="text.disabled" display="block" mt={1} textAlign="right">Tự động cập nhật mỗi 30 giây</Typography>
      </CardContent>
    </Card>
  );
}
