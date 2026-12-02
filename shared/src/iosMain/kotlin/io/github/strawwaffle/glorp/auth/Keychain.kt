package io.github.strawwaffle.glorp.auth

import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.value
import platform.CoreFoundation.CFDictionaryAddValue
import platform.CoreFoundation.CFDictionaryCreateMutable
import platform.CoreFoundation.CFMutableDictionaryRef
import platform.CoreFoundation.CFRelease
import platform.CoreFoundation.CFTypeRef
import platform.CoreFoundation.CFTypeRefVar
import platform.CoreFoundation.kCFBooleanTrue
import platform.CoreFoundation.kCFTypeDictionaryKeyCallBacks
import platform.CoreFoundation.kCFTypeDictionaryValueCallBacks
import platform.Foundation.CFBridgingRelease
import platform.Foundation.CFBridgingRetain
import platform.Foundation.NSData
import platform.Foundation.NSString
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.create
import platform.Foundation.dataUsingEncoding
import platform.Security.SecItemAdd
import platform.Security.SecItemCopyMatching
import platform.Security.SecItemDelete
import platform.Security.errSecItemNotFound
import platform.Security.errSecSuccess
import platform.Security.kSecAttrAccessible
import platform.Security.kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
import platform.Security.kSecAttrAccount
import platform.Security.kSecAttrService
import platform.Security.kSecClass
import platform.Security.kSecClassGenericPassword
import platform.Security.kSecMatchLimit
import platform.Security.kSecMatchLimitOne
import platform.Security.kSecReturnData
import platform.Security.kSecValueData

/**
 * A secret kept in the iOS Keychain (a generic password, this device only,
 * readable after the first unlock), as the Android app keeps its secrets in
 * the Keystore. [name] tells Glorp's secrets apart: the login, sync's token,
 * ControlC's.
 */
@OptIn(ExperimentalForeignApi::class, BetaInteropApi::class)
class KeychainSecretStore(private val name: String) : SecretStore {
    override fun load(): String? = memScoped {
        val query = query(returnData = true)
        val result = alloc<CFTypeRefVar>()
        val status = try { SecItemCopyMatching(query, result.ptr) } finally { CFRelease(query) }
        if (status == errSecItemNotFound) return null
        if (status != errSecSuccess) {
            AppLog.note("keychain", "couldn't read $name (status $status)")
            return null
        }
        val data = CFBridgingRelease(result.value) as? NSData ?: return null
        NSString.create(data = data, encoding = NSUTF8StringEncoding)?.toString()
    }

    override fun save(value: String?) {
        val query = query(returnData = false)
        SecItemDelete(query)
        CFRelease(query)
        if (value == null) return
        @Suppress("CAST_NEVER_SUCCEEDS")
        val data = (value as NSString).dataUsingEncoding(NSUTF8StringEncoding) ?: return
        val item = query(returnData = false)
        val bridged = CFBridgingRetain(data)
        CFDictionaryAddValue(item, kSecValueData, bridged)
        CFDictionaryAddValue(item, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly)
        val status = SecItemAdd(item, null)
        CFRelease(bridged)
        CFRelease(item)
        if (status != errSecSuccess) AppLog.note("keychain", "couldn't save $name (status $status)")
    }

    /** The item's address: Glorp's service and [name]; released by the caller. */
    private fun query(returnData: Boolean): CFMutableDictionaryRef? {
        val dict = CFDictionaryCreateMutable(null, 6, kCFTypeDictionaryKeyCallBacks.ptr, kCFTypeDictionaryValueCallBacks.ptr)
        val service: CFTypeRef? = CFBridgingRetain(SERVICE)
        val account: CFTypeRef? = CFBridgingRetain(name)
        CFDictionaryAddValue(dict, kSecClass, kSecClassGenericPassword)
        CFDictionaryAddValue(dict, kSecAttrService, service)
        CFDictionaryAddValue(dict, kSecAttrAccount, account)
        // The dictionary holds its own references now.
        CFRelease(service)
        CFRelease(account)
        if (returnData) {
            CFDictionaryAddValue(dict, kSecReturnData, kCFBooleanTrue)
            CFDictionaryAddValue(dict, kSecMatchLimit, kSecMatchLimitOne)
        }
        return dict
    }

    private companion object {
        const val SERVICE = "io.github.strawwaffle.glorp"
    }
}

/** The sign-in session (the site's cookies, never a password), kept in the Keychain. */
class KeychainSessionStore : SessionStore {
    private val secret = KeychainSecretStore("session")

    override fun load(): Session? = secret.load()?.let(Session::decode)

    override fun save(session: Session?) = secret.save(session?.let(Session::encode))
}
