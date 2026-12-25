'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Accordion from '@mui/material/Accordion'
import AccordionSummary from '@mui/material/AccordionSummary'
import AccordionDetails from '@mui/material/AccordionDetails'
import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import Divider from '@mui/material/Divider'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Alert from '@mui/material/Alert'

interface Section {
  id: string
  icon: string
  title: string
  content: React.ReactNode
}

const Step = ({ children }: { children: React.ReactNode }) => (
  <ListItem sx={{ py: 0.5 }}>
    <ListItemIcon sx={{ minWidth: 28 }}>
      <i className='ri-checkbox-blank-circle-fill' style={{ fontSize: 6 }} />
    </ListItemIcon>
    <ListItemText primary={children} />
  </ListItem>
)

const sections: Section[] = [
  {
    id: 'tong-quan',
    icon: 'ri-information-line',
    title: '1. Tổng quan hệ thống & vai trò người dùng',
    content: (
      <>
        <Typography paragraph>
          Hệ thống Quản lý hạ tầng thoát nước số hóa toàn bộ quy trình: lập kế hoạch bảo trì/sửa chữa →
          giao phiếu công việc cho đơn vị thi công → ghi nhật ký thi công → nghiệm thu kết quả, đồng thời
          quản lý tài sản trên bản đồ GIS, theo dõi sự cố, kiểm tra định kỳ và xuất báo cáo thống kê.
        </Typography>
        <Typography variant='subtitle2' fontWeight={600} sx={{ mb: 1 }}>Các vai trò (role) chính</Typography>
        <TableContainer>
          <Table size='small'>
            <TableHead>
              <TableRow>
                <TableCell><strong>Vai trò</strong></TableCell>
                <TableCell><strong>Phạm vi sử dụng</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow><TableCell>System Manager / App Super Admin</TableCell><TableCell>Toàn quyền: cấu hình hệ thống, người dùng, dữ liệu cả thoát nước &amp; cấp nước</TableCell></TableRow>
              <TableRow><TableCell>Drainage Admin / Drainage Manager</TableCell><TableCell>Quản lý toàn bộ nghiệp vụ thoát nước: kế hoạch, phiếu CV, danh mục cấu hình</TableCell></TableRow>
              <TableRow><TableCell>Drainage Dispatcher</TableCell><TableCell>Điều phối, giao phiếu công việc cho đơn vị/người thi công</TableCell></TableRow>
              <TableRow><TableCell>Drainage Inspector</TableCell><TableCell>Thực hiện kiểm tra hiện trường, báo cáo sự cố</TableCell></TableRow>
              <TableRow><TableCell>Drainage Reports Admin</TableCell><TableCell>Xem báo cáo, thống kê</TableCell></TableRow>
              <TableRow><TableCell>Drainage Viewer / Drainage Citizen</TableCell><TableCell>Xem thông tin, hoặc người dân báo cáo sự cố</TableCell></TableRow>
              <TableRow><TableCell>(Người được giao việc — không cần role riêng)</TableCell><TableCell>Vào "Công việc của tôi" để tiếp nhận/nộp kết quả thi công</TableCell></TableRow>
            </TableBody>
          </Table>
        </TableContainer>
        <Alert severity='info' sx={{ mt: 2 }}>
          Cấp nước (Water Supply) có nhóm vai trò tương ứng: Water Supply Admin/Manager/Incident Admin/Viewer.
        </Alert>
      </>
    ),
  },
  {
    id: 'ban-do',
    icon: 'ri-map-2-line',
    title: '2. Bản đồ (Map)',
    content: (
      <>
        <Typography paragraph>Menu <strong>Bản đồ</strong> hiển thị toàn bộ tài sản hạ tầng (cống, hố ga, trạm bơm, van, đồng hồ đo...) trên nền bản đồ 3D (CesiumJS).</Typography>
        <List dense>
          <Step>Click vào một tài sản trên bản đồ để xem thông tin chi tiết, ảnh, lịch sử kiểm tra.</Step>
          <Step>Dùng bộ lọc (loại tài sản, khu vực, lưu vực...) để thu hẹp hiển thị.</Step>
          <Step>Chuyển 2D/3D, chọn nền bản đồ (vệ tinh/đường phố) ở góc trên phải.</Step>
          <Step>Nút "Thêm tài sản" để vẽ vị trí (điểm/đường/vùng) và nhập thông tin tài sản mới.</Step>
          <Step>Khi chưa chọn tài sản nào, bản đồ tự mở ở vị trí mặc định — admin có thể đổi vị trí này tại <strong>Cài đặt hệ thống</strong>.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'ke-hoach',
    icon: 'ri-calendar-todo-line',
    title: '3. Kế hoạch (Plans)',
    content: (
      <>
        <Typography paragraph>Kế hoạch là tập hợp các công việc (nạo vét, sửa chữa, kiểm tra...) cần làm trên một nhóm tài sản, có thời hạn thực hiện.</Typography>
        <List dense>
          <Step>Vào <strong>Kế hoạch → Thêm mới</strong>: chọn loại kế hoạch, đơn vị quản lý, thời hạn, sau đó chọn danh sách tài sản cần xử lý (qua bản đồ hoặc danh mục) và loại hành động cho từng tài sản.</Step>
          <Step>Trang chi tiết kế hoạch hiển thị danh mục công việc (từng tài sản — trạng thái riêng) và tiến độ tổng hợp (số công trình đã hoàn thành/tổng số).</Step>
          <Step>Từ kế hoạch, có thể tạo Phiếu công việc để giao cho đơn vị thi công thực hiện một phần hoặc toàn bộ danh mục.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'phieu-cong-viec',
    icon: 'ri-file-list-3-line',
    title: '4. Phiếu công việc (Work Orders)',
    content: (
      <>
        <Typography paragraph>Phiếu công việc (CV) là lệnh giao việc cụ thể cho một đơn vị/người thi công, có thể gắn với 1 kế hoạch hoặc tạo độc lập (vd xử lý sự cố khẩn).</Typography>
        <Typography variant='subtitle2' fontWeight={600} sx={{ mb: 1 }}>Trạng thái phiếu công việc</Typography>
        <Stack direction='row' spacing={1} flexWrap='wrap' useFlexGap sx={{ mb: 2 }}>
          {['New (Chưa xử lý)', 'Assigned (Đã phân công)', 'Accepted (Đã tiếp nhận)', 'In Progress (Đang thi công)', 'On Hold (Tạm dừng)', 'Completed Pending Acceptance (Chờ nghiệm thu)', 'Accepted Completed (Đã nghiệm thu)', 'Failed (Không đạt)', 'Closed (Đã đóng)'].map(s => (
            <Chip key={s} label={s} size='small' variant='outlined' />
          ))}
        </Stack>
        <List dense>
          <Step>Tạo phiếu: chọn kế hoạch (nếu có), loại công việc, đơn vị/người thực hiện, mức ưu tiên, thời hạn dự kiến, danh sách công trình.</Step>
          <Step>Trang chi tiết phiếu có 3 tab: <strong>Thông tin phiếu CV</strong>, <strong>Nhật ký thi công</strong> (kèm ảnh trước/sau, click vào dòng để xem chi tiết), <strong>Biên bản nghiệm thu</strong> (kèm ảnh nghiệm thu).</Step>
          <Step>Hệ thống tự gửi thông báo cho người được giao khi phiếu mới được giao, và cảnh báo khi phiếu còn ≤2 ngày tới hạn hoặc đã quá hạn.</Step>
          <Step>Khi nghiệm thu "Không đạt" (cần làm lại), hệ thống <em>không</em> tự tạo phiếu mới — người quản lý cần tạo/giao lại phiếu công việc làm lại theo rework_note.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'cong-viec-cua-toi',
    icon: 'ri-user-line',
    title: '5. Công việc của tôi (dành cho người thi công)',
    content: (
      <>
        <Typography paragraph>Người được giao phiếu công việc (nhà thầu/đội thi công) vào menu <strong>Công việc của tôi</strong> để theo dõi và nộp kết quả — không cần quyền quản trị.</Typography>
        <List dense>
          <Step>Danh sách phiếu được giao, có thể lọc theo trạng thái.</Step>
          <Step>Bấm <strong>Tiếp nhận</strong> để xác nhận đã nhận việc (chuyển New/Assigned → Accepted).</Step>
          <Step>Bấm <strong>Nộp kết quả thi công</strong>: chọn loại hành động, phụ kiện thay thế (nếu có — chọn từ danh mục, không gõ tay), thể tích bùn nạo vét, vật tư sử dụng, kết quả, vấn đề phát sinh, và <strong>upload ảnh trước/sau thi công</strong>.</Step>
          <Step>Nếu phiếu gắn kế hoạch có nhiều công trình nhỏ, chọn từng công trình đã hoàn thành — tiến độ % tự tính theo tỉ lệ.</Step>
          <Step>Xem lại lịch sử nhật ký thi công và biên bản nghiệm thu của phiếu ở 2 tab riêng trong trang chi tiết.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'nghiem-thu',
    icon: 'ri-checkbox-circle-line',
    title: '6. Nghiệm thu (Acceptance)',
    content: (
      <>
        <Typography paragraph>Sau khi thi công xong (phiếu ở trạng thái "Chờ nghiệm thu"), người quản lý/giám sát tạo biên bản nghiệm thu.</Typography>
        <List dense>
          <Step>Tạo từ danh sách Phiếu công việc (nút nghiệm thu) hoặc trang <strong>Nghiệm thu → Thêm mới</strong>.</Step>
          <Step>Nhập kết quả (Đạt/Không đạt — chọn từ danh mục), ghi chú, và <strong>upload ảnh nghiệm thu</strong>.</Step>
          <Step>Nếu "Không đạt", tick "Yêu cầu làm lại" và ghi rõ lý do — hệ thống tự thông báo cho người thi công, nhưng <em>không tự tạo phiếu làm lại</em> (xem mục 4).</Step>
          <Step>Có thể tick "Đóng phiếu công việc" để chuyển phiếu sang trạng thái hoàn tất.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'su-co',
    icon: 'ri-alarm-warning-line',
    title: '7. Sự cố (Incidents)',
    content: (
      <List dense>
        <Step>Báo cáo sự cố: chọn loại sự cố, mức độ, nguồn báo, vị trí trên bản đồ, ảnh hiện trường.</Step>
        <Step>Có thể liên kết sự cố tới một Phiếu công việc xử lý sự cố đó.</Step>
        <Step>Dashboard tổng quan có tab "Sự cố khẩn cấp" để xử lý ưu tiên.</Step>
        <Step>Lưu ý: hiện hệ thống <em>chưa</em> tự động gửi thông báo khi có sự cố mới được báo cáo — cần chủ động vào trang Sự cố để theo dõi.</Step>
      </List>
    ),
  },
  {
    id: 'kiem-tra',
    icon: 'ri-search-eye-line',
    title: '8. Kiểm tra định kỳ (Inspections)',
    content: (
      <List dense>
        <Step>Tạo phiếu kiểm tra: chọn tài sản, loại kiểm tra, tình trạng kết cấu (thân cống/mối nối/nắp hố ga/miệng thu/xói mòn), đề xuất xử lý.</Step>
        <Step>Có thể upload ảnh kiểm tra hiện trường.</Step>
        <Step>Kết quả kiểm tra hiển thị tổng hợp ở dashboard ("Tình trạng kỹ thuật tài sản") và báo cáo "Kết quả kiểm tra".</Step>
      </List>
    ),
  },
  {
    id: 'bao-cao',
    icon: 'ri-file-chart-line',
    title: '9. Báo cáo & Thống kê',
    content: (
      <>
        <Typography paragraph>Menu <strong>Báo cáo</strong> cung cấp 8 loại báo cáo: theo loại tài sản, theo khu vực, sự cố, kế hoạch, phiếu công việc, đơn vị thực hiện, kết quả kiểm tra, báo cáo tổng hợp định kỳ.</Typography>
        <List dense>
          <Step>Mỗi báo cáo có thể lọc theo thời gian/khu vực/đơn vị và <strong>xuất Excel</strong> (nút "Xuất file" ở góc phải).</Step>
          <Step>Dashboard trang chủ tổng hợp KPI nhanh: tổng tài sản, sự cố đang xử lý, phiếu quá hạn, kế hoạch, chờ nghiệm thu, cùng các biểu đồ xu hướng.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'quan-tri',
    icon: 'ri-settings-4-line',
    title: '10. Quản trị hệ thống (dành cho Admin)',
    content: (
      <>
        <Typography variant='subtitle2' fontWeight={600}>Người dùng & Quyền</Typography>
        <List dense>
          <Step>Menu <strong>Người dùng & Quyền</strong>: tạo/sửa tài khoản, gán vai trò (role) theo nhóm trên.</Step>
        </List>
        <Typography variant='subtitle2' fontWeight={600} sx={{ mt: 1.5 }}>Cài đặt hệ thống</Typography>
        <List dense>
          <Step>Tên hệ thống, chữ nhỏ dưới tên, tiêu đề trang, logo, tên xã/phường — hiển thị ở header và trang đăng nhập.</Step>
          <Step>Tagline và mô tả hệ thống hiển thị ở trang đăng nhập.</Step>
          <Step>Vị trí + mức zoom mặc định của bản đồ khi chưa chọn tài sản nào — chọn trực tiếp trên bản đồ nhỏ trong trang cài đặt, hoặc nhập tọa độ thủ công.</Step>
        </List>
        <Typography variant='subtitle2' fontWeight={600} sx={{ mt: 1.5 }}>Danh mục cấu hình (Cấu hình & Danh mục)</Typography>
        <List dense>
          <Step>Các danh mục dùng chung trong toàn hệ thống: mức độ sự cố, loại sự cố, loại kiểm tra, loại kế hoạch, mức ưu tiên, loại hành động, kết quả nghiệm thu, vật liệu ống, <strong>phụ kiện thay thế</strong> (riêng cho thoát nước và cấp nước)... — thêm/sửa/xóa/bật-tắt từng mục, không cần sửa code.</Step>
        </List>
      </>
    ),
  },
  {
    id: 'thong-bao',
    icon: 'ri-notification-3-line',
    title: '11. Thông báo & phiên đăng nhập',
    content: (
      <List dense>
        <Step>Chuông thông báo ở góc trên phải hiển thị số chưa đọc, tự cập nhật mỗi 30 giây — báo khi được giao phiếu mới, có kết quả nghiệm thu, hoặc phiếu sắp/đã quá hạn.</Step>
        <Step>Nếu phiên đăng nhập hết hạn giữa lúc đang dùng, hệ thống sẽ hiện thông báo "Hết phiên đăng nhập" và tự động đưa về trang đăng nhập.</Step>
      </List>
    ),
  },
]

export default function HelpPage(): React.JSX.Element {
  return (
    <Box>
      <Typography variant='h5' fontWeight={600} sx={{ mb: 0.5 }}>
        <i className='ri-question-line' style={{ marginRight: 8 }} />
        Hướng dẫn sử dụng hệ thống
      </Typography>
      <Typography variant='body2' color='text.secondary' sx={{ mb: 2.5 }}>
        Tổng hợp cách sử dụng từng chức năng chính của hệ thống Quản lý hạ tầng thoát nước.
      </Typography>

      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ py: 1.5 }}>
          <Stack direction='row' spacing={1} flexWrap='wrap' useFlexGap>
            {sections.map(s => (
              <Chip
                key={s.id}
                size='small'
                icon={<i className={s.icon} style={{ fontSize: 16 }} />}
                label={s.title.replace(/^\d+\.\s*/, '')}
                component='a'
                href={`#${s.id}`}
                clickable
              />
            ))}
          </Stack>
        </CardContent>
      </Card>

      {sections.map((s, idx) => (
        <Box key={s.id} id={s.id} sx={{ scrollMarginTop: 80 }}>
          <Accordion defaultExpanded={idx === 0} sx={{ mb: 1.5, '&:before': { display: 'none' } }} variant='outlined'>
            <AccordionSummary expandIcon={<i className='ri-arrow-down-s-line' />}>
              <Stack direction='row' alignItems='center' gap={1}>
                <i className={s.icon} />
                <Typography fontWeight={600}>{s.title}</Typography>
              </Stack>
            </AccordionSummary>
            <Divider />
            <AccordionDetails sx={{ pt: 2 }}>{s.content}</AccordionDetails>
          </Accordion>
        </Box>
      ))}
    </Box>
  )
}
