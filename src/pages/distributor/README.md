# Màn hình Distributor

Danh mục và chi tiết lô hiển thị giá bán VND/100 kg cùng tồn khả dụng. QuantitySelector hỗ trợ bước 100 kg và MAX phần còn lại, gồm phần lẻ. Giỏ hàng giữ lựa chọn, kiểm tra lại tồn và đơn giá; gửi đơn chờ duyệt mới giữ chỗ thực tế.

Checkout yêu cầu thông tin nhận hàng và xác nhận chính sách WEIGHT_V2. Chi tiết đơn lưu đơn giá đã chốt, lượng ban đầu/thực tế, lịch sử, đề xuất hao hụt, phản hồi và lý do hủy. Đơn cũ nguyên lô giữ giá và lịch sử cũ. Thanh toán/hoàn tiền thực hiện bên ngoài hệ thống.

Các màn hình: DistributorDashboardPage, DistributorCatalogPage, DistributorLotDetailPage, DistributorCartPage, CreateDistributorOrderPage, DistributorOrderListPage và DistributorOrderDetailPage. Công cụ bản đồ chỉ hỗ trợ nhập địa chỉ; không xác nhận lịch vận chuyển hoặc thanh toán.

Kiểm thử trình duyệt dùng Edge, API và SQL local cô lập. Không dùng tài khoản/DB nghiệp vụ để tạo dữ liệu test.
