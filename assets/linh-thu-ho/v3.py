# Sinh v3.svg từ v2.svg: giữ khung/nền/đầu hổ chính diện, thêm thân hổ đứng ngang toàn thân.
import re, pathlib
here = pathlib.Path(__file__).parent
s = (here / "v2.svg").read_text(encoding="utf-8")

defs_extra = '''
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8431f"/>
      <stop offset="0.6" stop-color="#b8200f"/>
      <stop offset="1" stop-color="#7a1008"/>
    </linearGradient>
    <linearGradient id="belly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffb070" stop-opacity="0"/>
      <stop offset="1" stop-color="#ffc48a" stop-opacity="0.9"/>
    </linearGradient>
    <clipPath id="torsoClip"><path id="torsoPath" d="M215 240 C260 216 330 220 372 244 C398 260 402 300 384 330 C350 348 280 348 232 336 C212 318 206 270 215 240 Z"/></clipPath>
  </defs>'''
s = s.replace("  </defs>", defs_extra, 1)

body = '''<!-- Thân hổ đứng ngang -->
  <ellipse cx="270" cy="408" rx="130" ry="9" fill="#000" opacity="0.45"/>
  <g stroke="#2a0805" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
    <!-- chân xa -->
    <path d="M318 320 L320 398 L300 404 C298 412 346 412 348 402 L346 330 Z" fill="#8a140a"/>
    <path d="M222 322 L226 398 L206 404 C204 412 252 412 254 402 L252 330 Z" fill="#8a140a"/>
    <!-- đuôi -->
    <path d="M388 300 C436 296 446 232 414 192" fill="none" stroke-width="22"/>
    <path d="M388 300 C436 296 446 232 414 192" fill="none" stroke="#d0301a" stroke-width="14"/>
    <path d="M426 222 C432 210 424 200 414 192" fill="none" stroke="#1c0503" stroke-width="14"/>
    <!-- thân -->
    <path d="M215 240 C260 216 330 220 372 244 C398 260 402 300 384 330 C350 348 280 348 232 336 C212 318 206 270 215 240 Z" fill="url(#body)"/>
    <!-- chân gần -->
    <path d="M352 280 C396 290 398 336 374 352 L378 398 L356 404 C354 412 404 412 408 402 L402 352 C410 320 396 286 352 280 Z" fill="url(#body)"/>
    <path d="M176 318 C172 352 180 380 182 398 L160 404 C158 414 208 414 212 402 L210 330 Z" fill="url(#body)"/>
  </g>
  <g clip-path="url(#torsoClip)">
    <rect x="200" y="300" width="210" height="50" fill="url(#belly)"/>
    <g fill="#1c0503">
      <path d="M262 218 L278 262 L286 218 Z"/>
      <path d="M300 218 L314 276 L326 220 Z"/>
      <path d="M338 224 L348 284 L364 232 Z"/>
      <path d="M236 276 L268 300 L240 296 Z"/>
      <path d="M286 306 L312 326 L290 330 Z"/>
      <path d="M332 312 L356 326 L338 336 Z"/>
      <path d="M376 262 L396 268 L380 284 Z"/>
    </g>
  </g>
  <path d="M215 240 C260 216 330 220 372 244 C398 260 402 300 384 330 C350 348 280 348 232 336 C212 318 206 270 215 240 Z" fill="none" stroke="#2a0805" stroke-width="4.5"/>
  <g fill="#1c0503">
    <path d="M360 352 L388 346 L384 360 Z"/><path d="M174 350 L204 344 L200 358 Z"/>
  </g>
  <!-- Đầu hổ nhìn chính diện -->
  <g transform="translate(46 80) scale(0.55)">
  '''
s = s.replace("<!-- Đầu hổ -->\n  ", body, 1)
s = s.replace("</g>\n</svg>", "</g>\n  </g>\n</svg>")
(here / "v3.svg").write_text(s, encoding="utf-8")
