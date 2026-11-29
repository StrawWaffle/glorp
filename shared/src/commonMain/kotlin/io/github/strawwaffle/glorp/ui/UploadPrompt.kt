package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.upload.LitterboxTime
import io.github.strawwaffle.glorp.upload.PictureHost
import io.github.strawwaffle.glorp.upload.Prepared
import io.github.strawwaffle.glorp.upload.UploadStep
import io.github.strawwaffle.glorp.upload.retention

/**
 * Asked before every upload: the picture as it will go (drawn from the
 * stripped bytes), what was taken out of it, where it goes and for how long.
 */
@Composable
fun UploadPrompt(
    step: UploadStep,
    host: PictureHost,
    time: LitterboxTime,
    onUpload: () -> Unit,
    onCancel: () -> Unit,
) {
    val prepared: Prepared? = when (step) {
        is UploadStep.Ready -> step.prepared
        is UploadStep.Uploading -> step.prepared
        is UploadStep.Failed -> step.prepared
        UploadStep.Preparing -> null
    }
    AlertDialog(
        // Tapping outside doesn't stop an upload that's under way: Cancel does.
        onDismissRequest = { if (step !is UploadStep.Uploading) onCancel() },
        containerColor = Palette.Navy,
        title = { Text("Upload this picture?", color = Palette.White) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                if (prepared != null) {
                    AsyncImage(
                        model = prepared.picture.bytes,
                        contentDescription = "The picture",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp).padding(bottom = 10.dp),
                    )
                    Line(prepared.sizeLine, Palette.White)
                    Line(prepared.removedLine, Palette.White)
                    Line("To ${host.label}: ${retention(host, time)}. Anyone with the link can see it.", Palette.TextDim)
                    if (!host.previewed) Line("Chat doesn't show Litterbox pictures to others; they see the link.", Palette.TextDim)
                    Line("The link goes into your message. Nothing is sent until you send it.", Palette.TextDim)
                }
                when (step) {
                    UploadStep.Preparing -> Line("Removing hidden details …", Palette.TextDim)
                    is UploadStep.Uploading -> {
                        LinearProgressIndicator(
                            progress = { step.progress },
                            color = Palette.Blue,
                            trackColor = Palette.NavyLight,
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        )
                        Line("Uploading to ${host.label} … ${(step.progress * 100).toInt()}%", Palette.TextDim)
                    }
                    is UploadStep.Failed -> Line(step.reason, Palette.Orange)
                    is UploadStep.Ready -> Unit
                }
            }
        },
        confirmButton = {
            when {
                step is UploadStep.Ready -> TextButton(onClick = onUpload) { Text("Upload", color = Palette.Glorp) }
                step is UploadStep.Failed && step.prepared != null -> TextButton(onClick = onUpload) { Text("Retry", color = Palette.Glorp) }
            }
        },
        dismissButton = { TextButton(onClick = onCancel) { Text("Cancel", color = Palette.TextDim) } },
    )
}

@Composable
private fun Line(text: String, color: androidx.compose.ui.graphics.Color) {
    Text(text, color = color, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
}

/** Shown once, on turning uploads on in Settings. */
@Composable
fun UploadExplanation(host: PictureHost, onTurnOn: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Palette.Navy,
        title = { Text("Uploading pictures", color = Palette.White) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Line(
                    "A button beside the message box lets you pick a picture from your phone. Glorp uploads it to " +
                        "${host.label} (you can pick another host in these settings) and puts the link in your message.",
                    Palette.White,
                )
                Line("The picture becomes public: anyone with the link can see it.", Palette.White)
                Line(
                    "Before uploading, Glorp removes what pictures carry besides the picture, such as where it was taken " +
                        "and the camera, then checks it's gone. If anything is left, nothing is uploaded.",
                    Palette.TextDim,
                )
                Line("You're asked before every upload, and the link only goes into the message box. Nothing is sent until you send it.", Palette.TextDim)
            }
        },
        confirmButton = { TextButton(onClick = onTurnOn) { Text("Turn on", color = Palette.Glorp) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel", color = Palette.TextDim) } },
    )
}
