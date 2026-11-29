package io.github.strawwaffle.glorp.auth

/** One secret kept between launches (settings sync's device token, ControlC's). Android encrypts it as it does the login. */
interface SecretStore {
    fun load(): String?
    fun save(value: String?)
}

/** Keeps it only while the app runs. */
class MemorySecretStore(private var value: String? = null) : SecretStore {
    override fun load() = value
    override fun save(value: String?) {
        this.value = value
    }
}
