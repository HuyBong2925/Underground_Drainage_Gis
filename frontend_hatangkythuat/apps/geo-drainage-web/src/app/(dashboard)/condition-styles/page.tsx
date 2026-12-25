'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import { drainageConditionStyleApi } from '@/lib/services/drainageApi';
import type { DrainageConditionStyle } from '@/models/drainage-asset';
import { useUser } from '@/lib/store/UserContext';

export default function ConditionStylesPage() {
  const router = useRouter();
  const { can } = useUser();
  const [items, setItems] = useState<DrainageConditionStyle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    drainageConditionStyleApi
      .list({ fields: ['name', 'condition_level', 'display_name', 'color', 'badge_text', 'badge_color', 'blink', 'is_active'], limit: 100 })
      .then((r: any) => { setItems(r.data || r || []); setLoading(false); })
      .catch((err: any) => { setError(err.message || 'Có lỗi tải dữ liệu'); setLoading(false); });
  }, []);

  return (
    <div>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box>
          <Typography variant="h5" fontWeight={600} mt={0.5}>Kiểu hiển thị tình trạng thoát nước</Typography>
        </Box>
        {can('Drainage Condition Style', 'create') && (
          <Button variant="contained" size="small" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/condition-styles/create')}>
            Thêm kiểu
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box p={2}><Skeleton variant="rectangular" height={300} /></Box>
          ) : items.length === 0 ? (
            <Box p={4} textAlign="center">
              <Typography color="text.secondary">Chưa có kiểu hiển thị nào.</Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Cấp tình trạng</strong></TableCell>
                  <TableCell><strong>Tên hiển thị</strong></TableCell>
                  <TableCell><strong>Màu chính</strong></TableCell>
                  <TableCell><strong>Badge</strong></TableCell>
                  <TableCell><strong>Nhấp nháy</strong></TableCell>
                  <TableCell><strong>Kích hoạt</strong></TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((row) => (
                  <TableRow
                    key={row.name}
                    hover
                    sx={{ cursor: 'pointer' }}
                    onClick={() => router.push('/condition-styles/' + encodeURIComponent(row.name))}
                  >
                    <TableCell>{row.condition_level || '—'}</TableCell>
                    <TableCell>{row.display_name || '—'}</TableCell>
                    <TableCell>
                      {row.color ? (
                        <Box display="flex" alignItems="center" gap={1}>
                          <Box sx={{ width: 20, height: 20, borderRadius: '4px', bgcolor: row.color, border: '1px solid #ccc', flexShrink: 0 }} />
                          <Typography variant="body2">{row.color}</Typography>
                        </Box>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      {row.badge_text ? (
                        <Chip
                          label={row.badge_text}
                          size="small"
                          sx={{ bgcolor: row.badge_color || undefined, color: '#fff', fontWeight: 700 }}
                        />
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <Chip label={row.blink ? 'Có' : 'Không'} size="small" color={row.blink ? 'warning' : 'default'} />
                    </TableCell>
                    <TableCell>
                      <Chip label={row.is_active ? 'Hoạt động' : 'Tắt'} size="small" color={row.is_active ? 'success' : 'default'} />
                    </TableCell>
                    <TableCell align="right">
                      {can('Drainage Condition Style', 'write') && (
                        <IconButton size="small" onClick={e => { e.stopPropagation(); router.push('/condition-styles/' + encodeURIComponent(row.name)); }}>
                          <i className="ri-edit-line" />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
