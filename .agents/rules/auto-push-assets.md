---
trigger: always_on
description: "Check Blender MCP port 9876 (auto-start via scripts/start-blender-mcp.sh if offline) before Blender tasks, and auto-commit/push generated media and 3D assets (<= 95MB) to GitHub."
---

# Permanent Repository Rules for Blender MCP & Media Assets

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

## Mandatory Auto-Commit & Auto-Push After Asset Creation or Modification

Whenever you finish producing or modifying **any** of the following output files inside a Git repository connected to GitHub:

- Images: `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.gif`
- Videos: `*.mp4`, `*.mov`, `*.webm`
- 3D / WebGL models: `*.glb`, `*.gltf`
- Blender scenes: `*.blend` (skip temporary Blender auto-backups such as `*.blend1`, `*.blend2`)

You **MUST** automatically execute the following workflow before concluding your turn:

1. **Verify `.gitignore` does not block output formats**:
   - Confirm via `git check-ignore -v <file>` that the target output files (`*.png`, `*.mp4`, `*.glb`, `*.blend`, etc.) are not ignored.
   - Never add `*.png`, `*.mp4`, `*.glb`, or `*.blend` to `.gitignore` unless the user explicitly asks.

2. **Enforce the 95 MB GitHub file-size limit**:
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

3. **Commit and push automatically**:
   - Only commit when there are staged changes (`git diff --cached --quiet`).
   - Run `git commit -m "<clear descriptive message listing the updated assets>"`.
   - Run `git push` (setting upstream with `git push -u origin <branch>` if needed).
   - If the branch is protected or pushing directly to `main`/`master` is disallowed, push to a feature branch and open or update a pull request with `gh pr create` / `gh pr edit`.

4. **Safety boundaries**:
   - Never commit secrets, API keys, credentials, or `.env` files.
   - Never force-push (`--force` / `--force-with-lease`) without explicit user approval.
   - Never upload Blender backup files (`*.blend1`, `*.blend2`, etc.).

5. **Report clearly**:
   - After pushing, report the branch/commit hash, uploaded files, any skipped files (`> 95MB`), and any PR link created or updated.

---

## ملخص القواعد (بالعربية)

### فحص خادم Blender MCP قبل أي مهمة بلندر
في بداية أي مهمة متعلقة ببلندر (تصميم ثلاثي الأبعاد، خامات، تحريك، رندر، أو أوامر MCP)، يلتزم الوكيل تلقائيًا بما يلي:
1. فحص المنفذ **`9876`** على `127.0.0.1` للتأكد من عمل خادم Blender MCP.
2. إذا لم يكن الخادم يعمل، يقوم تلقائيًا بتشغيل **`bash scripts/start-blender-mcp.sh`** في الخلفية (كـ daemon أو عبر `nohup`) — أو `bash scripts/setup-blender-mcp.sh` أولًا إن لم يكن Blender مثبّتًا — والانتظار حتى يصبح المنفذ `9876` متاحًا قبل البدء بالتصميم.
3. عدم استخدام `bpy.ops.wm.read_factory_settings(use_empty=True)` داخل سكربتات MCP الحية لأنه يوقف إضافة `blender_mcp` والخادم؛ ويُمسَح المشهد عبر `bpy.data` بدلًا من ذلك.

### الرفع التلقائي للمخرجات إلى GitHub
فور الانتهاء من إنشاء أو تعديل أي صورة (`*.png`, `*.jpg`, `*.webp`, `*.gif`)، أو فيديو (`*.mp4`, `*.mov`, `*.webm`)، أو مجسم (`*.glb`, `*.gltf`)، أو مشهد بلندر (`*.blend` باستثناء النسخ الاحتياطية `*.blend1`)، يلتزم الوكيل تلقائيًا بما يلي:

1. التأكد من عدم حجب الملف في `.gitignore` عبر `git check-ignore -v`.
2. فحص حجم كل ملف وتجاهل أي ملف يتجاوز **`95MB` (`99614720` بايت)** لتجنب رفض GitHub، مع إبلاغ المستخدم به.
3. تنفيذ `git add` و `git commit` و `git push` تلقائيًا إلى المستودع (أو عبر فرع ميزة وطلب دمج إذا كان الفرع الرئيسي محميًا).
4. ذكر رقم الـ commit والفرع وقائمة الملفات المرفوعة وأي ملفات تم تجاوزها في الرد النهائي.
