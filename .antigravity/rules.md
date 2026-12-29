---
trigger: always_on
description: "Auto-stage, commit, and push generated or modified images, videos, GLB, and Blender files (<= 95MB) to GitHub."
---

# Permanent Auto-Push Rules for Media & 3D Assets

Applies across all future sessions and projects using this repository.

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

## ملخص القاعدة (بالعربية)

فور الانتهاء من إنشاء أو تعديل أي صورة (`*.png`, `*.jpg`, `*.webp`, `*.gif`)، أو فيديو (`*.mp4`, `*.mov`, `*.webm`)، أو مجسم (`*.glb`, `*.gltf`)، أو مشهد بلندر (`*.blend` باستثناء النسخ الاحتياطية `*.blend1`)، يلتزم الوكيل تلقائيًا بما يلي:

1. التأكد من عدم حجب الملف في `.gitignore` عبر `git check-ignore -v`.
2. فحص حجم كل ملف وتجاهل أي ملف يتجاوز **`95MB` (`99614720` بايت)** لتجنب رفض GitHub، مع إبلاغ المستخدم به.
3. تنفيذ `git add` و `git commit` و `git push` تلقائيًا إلى المستودع (أو عبر فرع ميزة وطلب دمج إذا كان الفرع الرئيسي محميًا).
4. ذكر رقم الـ commit والفرع وقائمة الملفات المرفوعة وأي ملفات تم تجاوزها في الرد النهائي.
