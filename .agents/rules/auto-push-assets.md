---
trigger: always_on
description: "Check Blender MCP port 9876 (auto-start if offline), always push directly to origin main (<= 95MB assets) for instant GitHub Pages updates, and use Network-First PWA cache busting."
---

# Permanent Repository Rules for Blender MCP, Direct GitHub Push & PWA

Applies across all future sessions and projects using this repository.

## Mandatory Blender MCP Server Check (Port 9876) Before Any Blender Task

At the **start** of any task involving Blender (3D modeling, materials, animation, rendering, `.blend` editing, `.glb`/`.gltf` export, or Blender MCP commands), you **MUST** verify that the Blender MCP server is listening on port `9876` before beginning design work:

1. **Check port `9876` on `127.0.0.1`**:
   ```bash
   python3 -c 'import socket, sys; s = socket.socket(); s.settimeout(1); sys.exit(0 if s.connect_ex(("127.0.0.1", 9876)) == 0 else 1)'
   ```
   *(Equivalently, `ss -tln | grep -q ':9876 '`.)*

2. **If port `9876` is NOT listening**:
   - Automatically start Blender MCP by running:
     ```bash
     bash scripts/start-blender-mcp.sh
     ```
     Run it persistently as a background daemon (`IsDaemon: true` when using `run_command`, or detached with `nohup bash scripts/start-blender-mcp.sh </dev/null >/dev/null 2>&1 &`), because `start-blender-mcp.sh` runs in the foreground under `xvfb-run`.
   - If Blender or the `blender_mcp` addon is not yet installed in the environment, run `bash scripts/setup-blender-mcp.sh` first (or `bash scripts/auto-start-blender-mcp.sh --daemon`).
   - Wait until `127.0.0.1:9876` accepts connections (verify with a quick socket probe or `get_addon_info` command) before starting any modeling or rendering task.

3. **Do NOT use `bpy.ops.wm.read_factory_settings(use_empty=True)`** inside live MCP `execute_code` scripts, as it unregisters the `blender_mcp` addon and shuts down the socket server on port `9876`. Clear objects/datablocks via `bpy.data` instead.

---

## Mandatory Direct Push to `main` (No Pull Requests) & Auto-Push for Media/3D Assets

Whenever you finish **any** code edit, web update, or creation/modification of the following output files inside this repository:

- Images: `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.gif`
- Videos: `*.mp4`, `*.mov`, `*.webm`
- 3D / WebGL models: `*.glb`, `*.gltf`
- Blender scenes: `*.blend` (skip temporary Blender auto-backups such as `*.blend1`, `*.blend2`)
- Web app / game / config files: `*.html`, `*.js`, `*.css`, `*.json`, `*.webmanifest`, `*.sh`, `*.md`

You **MUST** automatically execute the following workflow before concluding your turn:

1. **Always work on `main` (no Pull Requests) & push incrementally per milestone**:
   - Confirm the active branch is `main` (`git checkout main && git pull --ff-only origin main`). If edits were made on another branch, merge them locally into `main` first (`git checkout main && git merge --no-edit <branch>`).
   - **Phased milestone pushes (Token-loss prevention):** On any multi-part or long task, immediately run `git add`, `git commit`, and `git push origin main` after completing **each major phase/milestone** rather than waiting until the very end, so no progress is ever lost if token quota expires.
   - Push **directly** with **`git push origin main`** so GitHub Pages updates immediately without manual PR merges on GitHub.
   - *(Fallback only: if the remote or environment explicitly rejects direct pushes to `main` with branch protection / HTTP 403 policy error, report the exact error clearly and fall back to a branch + PR only when strictly blocked.)*

2. **Verify `.gitignore` does not block output formats**:
   - Confirm via `git check-ignore -v <file>` that the target output files (`*.png`, `*.mp4`, `*.glb`, `*.blend`, etc.) are not ignored.
   - Never add `*.png`, `*.mp4`, `*.glb`, or `*.blend` to `.gitignore` unless the user explicitly asks.

3. **Enforce the 95 MB GitHub file-size limit**:
   - Check the exact byte size of every candidate file before staging (`95 MiB = 99614720` bytes):
     ```bash
     for f in <files>; do
       if [ -f "$f" ]; then
         size=$(stat -c%s "$f")
         if [ "$size" -le 99614720 ]; then
           git add -- "$f"
         else
           echo "SKIPPED (>95MB): $f (${size} bytes)"
         fi
       fi
     done
     ```
   - **Skip** any file strictly larger than `95MB` (`99614720` bytes) so GitHub does not reject the push, and clearly report the skipped filename and size to the user.

4. **Commit and push directly to `origin main`**:
   - Only commit when there are staged changes (`git diff --cached --quiet`).
   - Run `git commit -m "<clear descriptive message listing the updated files>"`.
   - Run `git push origin main`.

5. **Safety boundaries**:
   - Never commit secrets, API keys, credentials, or `.env` files.
   - Never force-push (`--force` / `--force-with-lease`) without explicit user approval.
   - Never upload Blender backup files (`*.blend1`, `*.blend2`, etc.).

6. **Report clearly**:
   - After pushing, report the branch (`main`), commit hash, uploaded files, and any skipped files (`> 95MB`).

---

## Mandatory PWA Cache Busting (Network-First for Instant Mobile Updates)

For all Progressive Web App (`PWA`) pages and Service Workers (`sw.js`) in this repository:

1. Use a **Network-First** fetch strategy (`fetch(req, { cache: "no-store" })` falling back to `caches.match(req)` only when offline) for **all** same-origin HTML, JS, CSS, JSON, GLB/GLTF models, and image assets so mobile users (iOS Safari & Android Chrome) always receive the latest deployed version immediately.
2. Call **`self.skipWaiting()`** in the `install` event and **`self.clients.claim()`** in the `activate` event while deleting stale cache buckets (and bump `CACHE_NAME` whenever shipping breaking asset/code updates).
3. Register the Service Worker with **`{ updateViaCache: "none" }`** and call `reg.update()` on load so mobile browsers never serve a stale Service Worker script from HTTP cache.

---

## ملخص القواعد (بالعربية)

### 1. فحص خادم Blender MCP قبل أي مهمة بلندر
في بداية أي مهمة متعلقة ببلندر (تصميم ثلاثي الأبعاد، خامات، تحريك، رندر، أو أوامر MCP)، يلتزم الوكيل تلقائيًا بما يلي:
1. فحص المنفذ **`9876`** على `127.0.0.1` للتأكد من عمل خادم Blender MCP.
2. إذا لم يكن الخادم يعمل، يقوم تلقائيًا بتشغيل **`bash scripts/start-blender-mcp.sh`** في الخلفية (كـ daemon أو عبر `nohup`) — أو `bash scripts/setup-blender-mcp.sh` أولًا إن لم يكن Blender مثبّتًا — والانتظار حتى يصبح المنفذ `9876` متاحًا قبل البدء بالتصميم.
3. عدم استخدام `bpy.ops.wm.read_factory_settings(use_empty=True)` داخل سكربتات MCP الحية لأنه يوقف إضافة `blender_mcp` والخادم؛ ويُمسَح المشهد عبر `bpy.data` بدلًا من ذلك.

### 2. الدفع المباشر إلى `main` دون Pull Request والرفع التلقائي للمخرجات
فور الانتهاء من أي تعديل أو إنتاج أي صورة (`*.png`, `*.jpg`, `*.webp`, `*.gif`)، أو فيديو (`*.mp4`, `*.mov`, `*.webm`)، أو مجسم (`*.glb`, `*.gltf`)، أو مشهد بلندر (`*.blend` باستثناء `*.blend1`)، أو ملفات الويب واللعبة:
1. العمل دائمًا على الفرع الرئيسي **`main`** (أو دمج أي فرع فيه محليًا) وتنفيذ `git add` و `git commit` و **`git push origin main`** **مرحليًا فور إتمام كل جزء رئيسي** من أي مهمة طويلة لحفظ التقدم ومنع ضياعه، ودون إنشاء Pull Request لتحديث **GitHub Pages** فورًا *(ولا يُلجأ إلى فرع + PR إلا إذا رفض GitHub/البيئة الدفع المباشر صراحةً بسبب حماية الفرع).*
2. التأكد من عدم حجب الصيغ في `.gitignore` عبر `git check-ignore -v`.
3. فحص حجم كل ملف وتجاهل أي ملف يتجاوز **`95MB` (`99614720` بايت)** لتجنب رفض GitHub مع إبلاغ المستخدم به.
4. ذكر الفرع ورقم الـ commit وقائمة الملفات المرفوعة وأي ملفات تم تجاوزها في الرد النهائي.

### 3. التحديث الفوري لنسخة الموبايل (PWA Cache Busting)
1. استخدام استراتيجية **Network First** (`fetch(req, { cache: "no-store" })` مع الرجوع إلى الكاش فقط عند انقطاع الإنترنت) لجميع ملفات اللعبة والمجسمات والصور.
2. تفعيل **`self.skipWaiting()`** و **`self.clients.claim()`** وحذف الكاشات القديمة مع رفع رقم إصدار `CACHE_NAME` عند التحديثات الجوهرية.
3. تسجيل Service Worker بالخيار **`{ updateViaCache: "none" }`** واستدعاء `reg.update()` عند فتح الصفحة.
