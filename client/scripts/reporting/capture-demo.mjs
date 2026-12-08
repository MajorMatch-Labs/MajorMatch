import { mkdir, mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3000');
if (!['127.0.0.1', 'localhost'].includes(base.hostname) || base.protocol !== 'http:') {
  throw new Error('Use a local HTTP client server.');
}

const output = resolve('docs/demo');
const scratch = await mkdtemp(join(tmpdir(), 'majormatch-demo-'));
const size = { width: 1440, height: 900 };
const captions = [];
let rawVideo;
let browser;

function timestamp(elapsed) {
  return new Date(Math.max(0, Math.round(elapsed))).toISOString().slice(11, 23).replace('.', ',');
}

try {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch();
  const warmupPage = await browser.newPage();
  const blockApi = (route) => route.fulfill({ status: 503, json: { detail: 'Offline recording' } });
  try {
    await warmupPage.route('**/api/**', blockApi);
    for (const path of ['/', '/upload', '/result?demo=1']) {
      const response = await warmupPage.goto(new URL(path, base).href);
      if (!response?.ok()) throw new Error(`Could not load ${path}`);
    }
  } finally {
    await warmupPage.close();
  }
  const context = await browser.newContext({
    viewport: size,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    recordVideo: { dir: scratch, size },
  });
  await context.route('**/api/**', blockApi);
  const start = performance.now();
  const page = await context.newPage();
  rawVideo = await page.video().path();

  async function scene(message, duration) {
    const from = performance.now() - start;
    // These holds pace the recording so a viewer can read the captions.
    await page.waitForTimeout(duration);
    captions.push(`${captions.length + 1}\n${timestamp(from)} --> ${timestamp(performance.now() - start)}\n${message}\n`);
  }

  async function screenshot(name) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(output, `${name}.png`) });
  }

  await page.goto(base.href);
  await page.getByRole('heading', { level: 1, name: /Hiểu năng lực của bạn/ }).waitFor();
  await screenshot('home');
  await scene('MajorMatch giúp sinh viên khám phá chuyên ngành\nvà biết kỹ năng nào nên học tiếp.', 5200);
  await page.getByRole('link', { name: 'Bắt đầu với hồ sơ của tôi' }).click();
  await page.getByRole('heading', { name: 'Bắt đầu với thông tin của bạn' }).waitFor();
  await screenshot('survey');
  await scene('Mở hồ sơ để xem trước khảo sát.\nĐăng nhập để tải PDF, lưu câu trả lời và nhận gợi ý cá nhân.', 6500);
  await page.getByRole('heading', { name: /Lĩnh vực quan tâm và khảo sát sở thích/ }).scrollIntoViewIfNeeded();
  await scene('Chọn lĩnh vực bạn quan tâm và trả lời 10 câu hỏi RIASEC.\nCó thể bắt đầu khi chưa có bảng điểm.', 6000);
  await page.getByRole('navigation').getByRole('link', { name: 'Trang chủ' }).click();
  await page.getByRole('link', { name: 'Xem báo cáo minh họa' }).click();
  await page.getByRole('note').getByText('Dữ liệu minh họa.', { exact: true }).waitFor();
  await screenshot('sample-report');
  await scene('Chọn “Xem báo cáo minh họa” để xem hồ sơ mẫu.\nCác điểm trong phần này dùng dữ liệu tổng hợp.', 6300);
  const majors = page.getByRole('region', { name: 'Các chuyên ngành gợi ý' });
  await majors.getByRole('button', { pressed: false }).first().click();
  await majors.getByRole('button', { pressed: true }).waitFor();
  await scene('Chọn ngành khác để so sánh năng lực hiện tại\nvới mức tham chiếu của ngành đó.', 5800);
  await page.getByRole('table', { name: /So sánh năng lực/ }).scrollIntoViewIfNeeded();
  await scene('Đọc số liệu trong bảng nếu khó nhìn biểu đồ radar.\nDùng chênh lệch để chọn kỹ năng cần tìm hiểu thêm.', 5900);
  await page.getByRole('heading', { name: 'Bạn muốn tìm hiểu sâu hơn?' }).scrollIntoViewIfNeeded();
  await scene('Với hồ sơ cá nhân, bạn có thể chọn ngành để tạo lộ trình.\nVideo này minh họa luồng khách và báo cáo mẫu.', 6400);

  await context.close();
  await writeFile(join(scratch, 'captions.srt'), captions.join('\n'), 'utf8');
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', rawVideo,
    '-vf', "pad=1440:1020:0:0:color=0x0F172A,subtitles=captions.srt:force_style='FontName=Segoe UI,FontSize=14,Outline=0,Shadow=0,MarginV=8'",
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart',
    join(output, 'majormatch-demo.mp4'),
  ], { cwd: scratch, stdio: 'inherit' });
  console.log(`Saved captioned video and three screenshots in ${output}`);
} finally {
  await browser?.close();
  for (const file of [rawVideo, join(scratch, 'captions.srt')].filter(Boolean)) {
    await unlink(file).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  }
  await rmdir(scratch);
}
