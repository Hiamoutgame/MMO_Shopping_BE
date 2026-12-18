# Chạy backend bằng Docker: local và VPS Ubuntu

Scope: Internal

Backend chạy bằng hai container là `app` (NestJS) và `redis`. Hai thành phần còn lại nằm ngoài Docker: database dùng **Neon**, ảnh lưu trên **Cloudinary**. Image được build trên máy dev rồi đẩy lên **Docker Hub**; VPS chỉ cần pull về. Nginx cài thẳng trên VPS và chuyển request `/api/` vào `127.0.0.1:4000`.

```
Trình duyệt ──HTTPS──► nginx (VPS :443) ──► 127.0.0.1:4000 ──► container app ──► redis (container)
                                                                     ├──► Neon Postgres
                                                                     └──► Cloudinary
```

File liên quan: [`Dockerfile`](../../Dockerfile), [`docker-compose.yml`](../../docker-compose.yml), [`.env.example`](../../.env.example), [`scripts/docker-push.mjs`](../../scripts/docker-push.mjs), [`deploy/nginx/`](../../deploy/nginx).

> ⚠️ **Local và VPS dùng chung một database Neon.** Lệnh migration hay seed chạy ở đâu thì dữ liệu thật cũng đổi theo. Mỗi bản phát hành chỉ chạy migration **một lần, ở một nơi** (nên chạy trên VPS).

## 1. Chuẩn bị `.env`

Copy `.env.example` thành `.env` rồi điền giá trị. Các biến cần kiểm tra:

| Biến | Ghi chú |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DB_SSL=true` | Lấy ở Neon → *Connect*. URL **pooled** cho app, URL **direct** cho migration |
| `REDIS_PASSWORD` | Chuỗi ngẫu nhiên dài. Compose dùng nó để đặt mật khẩu cho Redis |
| `CLOUDINARY_URL` | **Bắt buộc**: dạng `cloudinary://<api_key>:<api_secret>@<cloud_name>`, copy ở Cloudinary dashboard. Container chạy `NODE_ENV=production`, thiếu thì app dừng ngay khi khởi động. Các biến lẻ `CLOUDINARY_CLOUD_NAME`/`_API_KEY`/`_API_SECRET` (nếu có) ghi đè từng phần |
| `CORS_ORIGIN` | Domain của FE. Để trống thì production chặn mọi origin |
| `TRUST_PROXY=1` | Để audit log ghi đúng IP thật của khách khi đứng sau nginx |
| `IMAGE`, `TAG` | Tên image trên Docker Hub, ví dụ `youruser/mmo-shopping-be` và `latest` |
| `PORT`, `APP_BIND_IP`, `APP_PORT` | Cổng app nghe, và địa chỉ:cổng mà compose mở trên máy chủ. Mặc định là `127.0.0.1:4000` |
| `REDIS_BIND_IP`, `REDIS_HOST_PORT`, `REDIS_MAXMEMORY` | Tương tự cho Redis. Mặc định là `127.0.0.1:6379`, RAM tối đa `128mb` |

Bên trong container, compose tự ghi đè `NODE_ENV=production`, `REDIS_HOST=redis` và `REDIS_PORT=6379`. `redis` là tên service trong mạng Docker, không phải IP, nên chạy trên máy nào cũng đúng.

**Về `127.0.0.1`.** Đây là địa chỉ loopback, nghĩa là "chính máy này". Trên mọi máy nó đều như nhau, không phải IP riêng của máy nào, nên không cần đổi khi chuyển sang VPS khác. Mặc định compose chỉ mở cổng ở `127.0.0.1`: từ Internet không gọi thẳng được app hay Redis, chỉ nginx chạy cùng máy mới gọi được. Chỉ đặt `APP_BIND_IP=0.0.0.0` khi có máy khác cần gọi thẳng vào app, và khi đó phải chặn bằng firewall. IP thật của VPS chỉ xuất hiện ở hai chỗ: bản ghi DNS (bước 5.1) và secret `DEPLOY_HOST` của CD (bước 6). Không file nào trong repo chứa IP này.

**Không copy `.env` của máy dev lên VPS.** File đó còn chứa mật khẩu VPS và các tài khoản phục vụ dev. Mọi biến trong `.env` đều được nạp vào container và ai chạy `docker inspect` cũng đọc được. Trên VPS, hãy tạo `.env` mới từ `.env.example`.

## 2. Chạy thử ở local (Windows, Docker Desktop)

```powershell
docker compose up -d --build
```

```powershell
docker compose ps
```

```powershell
curl.exe http://127.0.0.1:4000/api
```

`docker compose ps` phải báo `app` và `redis` ở trạng thái `healthy`. Xem log bằng `docker compose logs -f app`, dừng bằng `docker compose down`. Dữ liệu Redis vẫn giữ trong volume `redis-data`.

Khi dev bằng `npm run start:dev` (ngoài Docker), chỉ cần chạy Redis: `npm run redis:up`. Redis lúc đó mở ở `127.0.0.1:6379`.

## 3. Đẩy image lên Docker Hub

1. Tạo repo **private** `mmo-shopping-be` trên hub.docker.com.
2. Đăng nhập một lần: `docker login`.
3. Build cho `linux/amd64` và push lên:

```powershell
npm run docker:push
```

Tag mặc định là commit SHA hiện tại, kèm thêm `latest`. Muốn đặt tag riêng thì chạy `npm run docker:push -- v1.0.0`.

## 4. Cài lần đầu trên VPS Ubuntu

Đăng nhập VPS bằng SSH rồi chạy từng khối lệnh.

**Cài Docker Engine và compose plugin:**

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # đăng xuất rồi SSH lại để có quyền docker
docker compose version
```

**Mở firewall** (chỉ SSH và web; cổng 4000 và 6379 không mở ra ngoài):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'   # chạy sau khi đã cài nginx ở bước 5
sudo ufw enable
```

**Thư mục chạy app.** VPS chỉ cần hai file là `docker-compose.yml` và `.env`, không cần source code:

```bash
mkdir -p /root/mmo-be
cd /root/mmo-be
# Copy docker-compose.yml và .env từ máy dev lên, ví dụ chạy trên máy dev:
#   scp docker-compose.yml .env user@IP_VPS:/root/mmo-be/
chmod 600 .env
```

**Chạy:**

```bash
docker login
docker compose pull
docker compose up -d
docker compose ps
curl http://127.0.0.1:4000/api
```

**Migration và tạo admin** (chỉ chạy khi cần, nhớ cảnh báo DB dùng chung ở đầu tài liệu):

```bash
docker compose run --rm app node ./node_modules/typeorm/cli.js migration:show -d dist/database/data-source.js
docker compose run --rm app node ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker compose run --rm app sh -c "node scripts/seed-roles.js && node scripts/seed-admin.js"
```

## 5. Nginx cho người mới

Nginx là web server đứng trước app. Nó nhận request từ Internet ở cổng 80 (HTTP) và 443 (HTTPS), giữ chứng chỉ SSL, rồi chuyển request `/api/...` vào app ở `127.0.0.1:4000`. Nhờ vậy app không phải mở cổng ra ngoài.

Vài khái niệm cần biết:
- `/etc/nginx/sites-available/`: nơi chứa các file cấu hình site.
- `/etc/nginx/sites-enabled/`: chứa symlink tới những site đang bật. Nginx chỉ đọc thư mục này.
- `server { ... }`: một khối cấu hình cho một tên miền.
- `location /api/ { proxy_pass ...; }`: chuyển mọi đường dẫn bắt đầu bằng `/api/` sang app.
- Sau mỗi lần sửa, luôn kiểm tra rồi nạp lại: `sudo nginx -t && sudo systemctl reload nginx`. `nginx -t` báo lỗi cú pháp trước khi áp dụng.

**5.1. Trỏ tên miền.** Ở trang quản lý DNS, tạo bản ghi `A` cho `your-domain.vn` và `www` trỏ về IP VPS. Đợi `ping your-domain.vn` ra đúng IP rồi mới làm tiếp.

**5.2. Cài nginx và bật site HTTP:**

```bash
sudo apt update && sudo apt install -y nginx
sudo mkdir -p /var/www/mmo-shopping /var/www/certbot
# copy deploy/nginx/mmo-shopping.http.conf từ repo lên VPS, rồi:
sudo cp mmo-shopping.http.conf /etc/nginx/sites-available/mmo-shopping.conf
sudo sed -i 's/mmo-shopping.vn/your-domain.vn/g' /etc/nginx/sites-available/mmo-shopping.conf
sudo ln -sfn /etc/nginx/sites-available/mmo-shopping.conf /etc/nginx/sites-enabled/mmo-shopping.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
curl http://your-domain.vn/api
```

**5.3. Bật HTTPS bằng Let's Encrypt.** Certbot tự xin chứng chỉ, tự sửa file nginx để thêm cổng 443 và chuyển HTTP sang HTTPS:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.vn -d www.your-domain.vn
sudo certbot renew --dry-run   # thử gia hạn; certbot đã tự cài lịch gia hạn
```

Bản [`mmo-shopping.conf`](../../deploy/nginx/mmo-shopping.conf) là cấu hình HTTPS viết sẵn, dùng khi muốn tự quản lý thay vì để certbot sửa file.

**5.4. FE (tuỳ chọn).** File conf đã phục vụ FE tĩnh từ `/var/www/mmo-shopping`. Copy thư mục `dist/` của bản build FE vào đó là chạy được.

**Lỗi hay gặp:**

| Triệu chứng | Nguyên nhân thường gặp | Cách xem |
| --- | --- | --- |
| `502 Bad Gateway` | App chưa chạy hoặc đang khởi động lại | `docker compose ps`, `docker compose logs app` |
| `413 Request Entity Too Large` | Upload vượt `client_max_body_size` (đang đặt 55m) | Sửa file conf rồi `nginx -t && reload` |
| `nginx -t` báo lỗi | Sai cú pháp, thường do thiếu `;` hoặc `}` | Đọc số dòng trong thông báo lỗi |
| Không vào được trang | DNS chưa trỏ đúng, hoặc firewall chưa mở 80/443 | `ping your-domain.vn`, `sudo ufw status` |
| Lỗi CORS ở trình duyệt | `CORS_ORIGIN` chưa có domain FE | Sửa `.env` rồi `docker compose up -d` |

Log nginx nằm ở `/var/log/nginx/access.log` và `/var/log/nginx/error.log` (xem trực tiếp: `sudo tail -f /var/log/nginx/error.log`).

## 6. Cập nhật phiên bản

1. Trên máy dev: `npm run docker:push` và ghi lại tag (SHA) vừa in ra.
2. Trên VPS:

```bash
cd /root/mmo-be
docker compose pull && docker compose up -d
# nếu bản mới có migration:
docker compose run --rm app node ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker image prune -f
```

**Rollback:** đặt `TAG=<sha-cũ>` trong `.env` rồi chạy `docker compose pull && docker compose up -d`. Migration đã chạy thì không tự quay lại; xử lý riêng bằng `migration:revert` sau khi đã cân nhắc kỹ.

### Tự động bằng GitHub Actions (tuỳ chọn)

Mỗi lần push lên `main` hoặc tạo tag `v*.*.*`, [`cd.yml`](../../.github/workflows/cd.yml) chạy CI và e2e, build `linux/amd64`, rồi push lên Docker Hub với tag là SHA ngắn (giống `npm run docker:push`) cộng thêm `latest`. Cần cấu hình trong GitHub → Settings → Secrets and variables → Actions:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Variable | `DOCKERHUB_IMAGE` | `youruser/mmo-shopping-be` |
| Secret | `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` | Tài khoản Docker Hub và access token (Docker Hub → Account settings → Personal access tokens) |
| Secret (để tự deploy) | `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` | IP/domain VPS, user SSH, private key mà VPS cho phép đăng nhập |
| Secret (để tự deploy) | `DEPLOY_PORT` | Cổng SSH của VPS (số bạn dùng sau `ssh -p`). Bỏ trống thì dùng 22 |

Không đặt secret deploy nào thì bước deploy được bỏ qua. Khi có `DEPLOY_HOST`, `DEPLOY_USER` và `DEPLOY_SSH_KEY`, CD SSH vào VPS (tự tin vân tay VPS, giống bấm "yes" trên Termius), vào thư mục `/root/mmo-be`, ghi `IMAGE=<DOCKERHUB_IMAGE>` và `TAG=<sha>` vào `.env`, rồi `pull` và `up` và chờ app healthy. CD **không chạy migration** vì DB dùng chung; bạn tự chạy migration trước khi merge.

## 7. Theo dõi

- Xem log: `docker compose logs -f --tail=200 app`. Log tự xoay vòng, tối đa 3 file × 10MB cho mỗi container.
- Xem tài nguyên: `docker stats`.
- Redis bật AOF và lưu trong volume `redis-data`. Dữ liệu chính (đơn, ví) nằm trên Neon; sao lưu bằng tính năng backup và branch của Neon.

## 8. Giữ compute Neon ở mức thấp

Gói Free của Neon cho 100 CU-giờ mỗi tháng. Compute chỉ tự ngủ sau **5 phút không có query** và thời gian chờ 5 phút đó vẫn bị tính. Nếu DB thức 24/7 ở 0,25 CU thì một tháng tốn khoảng 182 CU-giờ, vượt hạn mức và Neon sẽ tạm dừng compute tới kỳ sau. Vì vậy app không được query DB theo chu kỳ ngắn hơn 5 phút khi không có việc.

Các job định kỳ (từ 17/12/2026) giữ việc cần làm trong bộ nhớ và chỉ đọc lại DB khi app khởi động, khi có tín hiệu và một lần mỗi ngày lúc 03:00 theo giờ container (UTC, tức 10:00 giờ Việt Nam).

| Job | Chu kỳ | Khi nào chạm DB |
| --- | --- | --- |
| Hủy đơn QR quá hạn (`PaymentTimeoutWorker`) | 1 phút | Khi có đơn tới hạn trong bộ nhớ. `checkoutDirect` ghi hạn của đơn mới vào bộ nhớ |
| Đưa yêu cầu Buff đang chờ vào hàng đợi (`enqueuePendingRequests`) | 30 giây | Khi khởi động, sau một lần đưa vào hàng đợi thất bại |
| Cập nhật trạng thái đơn Buff (`BuffStatusPollerService`) | 30 giây | Gọi nhà cung cấp mỗi lượt khi có đơn đang chạy. Chỉ ghi DB khi trạng thái hoặc số lượng đổi. Đọc lại danh sách khi worker vừa gửi đơn mới |
| Cập nhật giá Buff (`refreshPrices`) | 1 giờ | Khi bảng giá nhà cung cấp khác lần trước |
| Đối soát SePay (`SEPAY_AUTO_SYNC_INTERVAL_MS`) | Tắt (0) | Để 0 trên VPS. Nếu bật, mỗi lần chạy đều chạm DB, nên đặt từ 15 phút trở lên |

Những điều cần nhớ:

- **Chỉ chạy một app 24/7 với Neon.** Local và VPS dùng chung DB. Đơn QR tạo từ app local chỉ được app local hủy đúng hạn; nếu tắt app local trước khi đơn hết hạn, tài khoản đó bị giữ tới lần đọc lại hằng ngày hoặc lần khởi động lại VPS. Không để app local chạy liên tục.
- Health check của Docker gọi `GET /api`, không chạm DB.
- `DATABASE_URL` phải là URL **pooled** (host có `-pooler`).
- Thêm cron mới thì theo cùng cách: giữ việc trong bộ nhớ hoặc Redis, không query DB mỗi lượt.
- Kiểm tra: Neon Console → *Monitoring*. Khi không có khách, biểu đồ phải có dải "Endpoint inactive" xen giữa các lần thức.
