package io.github.strawwaffle.glorp.site

/**
 * The group values of every match of this pattern in [input], in order, as
 * `findAll(input).map { it.groupValues }` gives them, but read with a single
 * matcher.
 *
 * On Android, `findAll` starts a new `java.util.regex.Matcher` on the whole
 * input for each match, and each one holds a native copy of the input until
 * the garbage collector finalises it. Over the site's emote stylesheet
 * (250 KB, about a thousand rules) that briefly took 300 MB to 1 GB of native
 * memory at every launch, enough for the system to kill the app on a
 * 2 GB device with a stream playing. Use this for long inputs.
 */
internal expect fun Regex.groupsOfAll(input: CharSequence): List<List<String>>
