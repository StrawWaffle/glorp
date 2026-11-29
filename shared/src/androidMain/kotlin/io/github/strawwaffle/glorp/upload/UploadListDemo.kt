package io.github.strawwaffle.glorp.upload

/**
 * Dev builds only (`--es upload-list-demo 1`): made-up rows in the recent
 * uploads, for screenshots. Nothing is uploaded; the femboy.beauty row's
 * delete link has a key that isn't one. `--es upload-list-demo clear` empties
 * the list again.
 */
fun fillUploadListDemo(context: android.content.Context, deleteLinks: io.github.strawwaffle.glorp.auth.SecretStore, how: String) {
    val now = System.currentTimeMillis()
    var at = now - 26 * 3_600_000L
    val list = io.github.strawwaffle.glorp.upload.RecentUploads(
        io.github.strawwaffle.glorp.chat.SharedChatPrefs(context), deleteLinks, io.github.strawwaffle.glorp.net.uploadHttpClient(),
    ) { at }
    if (how == "clear") return list.clear()
    fun swatch(a: Int, b: Int): ByteArray? {
        val bitmap = android.graphics.Bitmap.createBitmap(320, 240, android.graphics.Bitmap.Config.ARGB_8888)
        android.graphics.Canvas(bitmap).drawPaint(android.graphics.Paint().apply {
            shader = android.graphics.LinearGradient(0f, 0f, 320f, 240f, a, b, android.graphics.Shader.TileMode.CLAMP)
        })
        val out = java.io.ByteArrayOutputStream()
        bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
        return io.github.strawwaffle.glorp.upload.thumbnail(out.toByteArray())
    }
    val host = io.github.strawwaffle.glorp.upload.PictureHost.entries
    list.add(host[1], io.github.strawwaffle.glorp.upload.Uploaded("https://files.catbox.moe/demo01.png"), null, swatch(0xFF2E7D32.toInt(), 0xFFA5D6A7.toInt()))
    at = now - 40 * 60_000L
    list.add(host[0], io.github.strawwaffle.glorp.upload.Uploaded("https://femboy.beauty/demo2", "https://femboy.beauty/delete?demo-not-a-key"), null, swatch(0xFF6A1B9A.toInt(), 0xFFF48FB1.toInt()))
    at = now - 25 * 60_000L
    list.add(host[2], io.github.strawwaffle.glorp.upload.Uploaded("https://litter.catbox.moe/demo03.jpg"), 3_600_000L, swatch(0xFFE65100.toInt(), 0xFFFFE082.toInt()))
    at = now - 10 * 60_000L
    list.add(host[3], io.github.strawwaffle.glorp.upload.Uploaded("https://controlc.com/demo04"), 3 * 3_600_000L, swatch(0xFF01579B.toInt(), 0xFF80DEEA.toInt()))
}
