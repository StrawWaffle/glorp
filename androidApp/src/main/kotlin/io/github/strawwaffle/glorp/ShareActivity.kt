package io.github.strawwaffle.glorp

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.upload.MAX_UPLOAD
import io.github.strawwaffle.glorp.upload.PickedPicture
import io.github.strawwaffle.glorp.upload.SharedPictures

/**
 * Glorp in the share sheet for pictures, while "Upload pictures shared to
 * Glorp" is on (the manifest has it disabled; [setShareTarget] turns it on).
 * It shows nothing: it reads the shared picture while it holds the right to,
 * hands it to the running app and opens Glorp's own task, so a share never
 * starts a second Glorp (and a second chat connection) in the other app's task.
 */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val uri = sharedUri(intent)
        if (uri == null) {
            finish()
            return
        }
        Thread {
            val picked = readPicture(applicationContext, uri)
            runOnUiThread {
                SharedPictures.pending.value = picked
                startActivity(
                    Intent(this, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                )
                finish()
            }
        }.start()
    }

    @Suppress("DEPRECATION")
    private fun sharedUri(intent: Intent?): Uri? {
        if (intent?.action != Intent.ACTION_SEND) return null
        return if (android.os.Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
    }

    companion object {
        /** Puts Glorp in the share sheet for pictures, or takes it out. */
        fun setShareTarget(context: Context, on: Boolean) {
            val component = ComponentName(context, ShareActivity::class.java)
            val state = if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            val pm = context.packageManager
            if (pm.getComponentEnabledSetting(component) == state) return
            pm.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
            AppLog.note("upload", if (on) "in the share sheet" else "out of the share sheet")
        }
    }
}

/** A picture's bytes from [uri], up to the upload limit. */
internal fun readPicture(context: Context, uri: Uri): PickedPicture = try {
    context.contentResolver.openInputStream(uri)?.use { input ->
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            total += n
            if (total > MAX_UPLOAD) return PickedPicture(null, "The picture is over 50 MB; Glorp uploads pictures up to 50 MB")
            out.write(buf, 0, n)
        }
        PickedPicture(out.toByteArray())
    } ?: PickedPicture(null, "The picture couldn't be opened")
} catch (e: Exception) {
    AppLog.note("upload", "couldn't read the picture", e)
    PickedPicture(null, "The picture couldn't be opened")
}
