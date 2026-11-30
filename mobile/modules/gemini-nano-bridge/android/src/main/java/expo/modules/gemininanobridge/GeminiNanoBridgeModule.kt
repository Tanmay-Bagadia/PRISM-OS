package expo.modules.gemininanobridge

import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Expo native module bridging Android AICore / ML Kit GenAI (Gemini Nano)
 * with graceful unavailability reporting on unsupported devices and emulators.
 */
class GeminiNanoBridgeModule : Module() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  override fun definition() = ModuleDefinition {
    Name("GeminiNanoBridge")

    Events("onNanoDownloadProgress")

    AsyncFunction("checkAvailability") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        promise.resolve(
          mapOf(
            "supported" to false,
            "status" to "unavailable",
            "downloadProgress" to 0.0,
            "error" to "Android 14+ (API 34) is required for AICore Gemini Nano"
          )
        )
        return@AsyncFunction
      }

      scope.launch {
        try {
          val status = probeGenAiAvailability()
          promise.resolve(status)
        } catch (err: Throwable) {
          promise.resolve(
            mapOf(
              "supported" to false,
              "status" to "unavailable",
              "downloadProgress" to 0.0,
              "error" to (err.message ?: "AICore Gemini Nano unavailable")
            )
          )
        }
      }
    }

    AsyncFunction("generateText") { prompt: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        promise.reject("ERR_NANO_UNAVAILABLE", "Android 14+ is required for Gemini Nano", null)
        return@AsyncFunction
      }

      scope.launch {
        try {
          val text = runOnDeviceInference(prompt)
          promise.resolve(text)
        } catch (err: Throwable) {
          promise.reject(
            "ERR_NANO_INFERENCE",
            err.message ?: "On-device Gemini Nano inference failed",
            err
          )
        }
      }
    }
  }

  /**
   * Probes ML Kit GenAI / AICore availability via reflection so the module compiles
   * cleanly even when optional GenAI AARs are not bundled for simulator/iOS builds.
   */
  private fun probeGenAiAvailability(): Map<String, Any?> {
    val generationClass = runCatching {
      Class.forName("com.google.mlkit.genai.prompt.Generation")
    }.getOrNull()

    if (generationClass == null) {
      return mapOf(
        "supported" to false,
        "status" to "unavailable",
        "downloadProgress" to 0.0,
        "error" to "AICore / ML Kit GenAI runtime not present on this device"
      )
    }

    val client = generationClass.getMethod("getClient").invoke(null)
    val checkMethod = client.javaClass.getMethod("checkStatus")
    val taskOrFuture = checkMethod.invoke(client)
    val rawStatus = awaitGuavaOrTask(taskOrFuture)?.toString()?.lowercase() ?: "unavailable"

    return when {
      rawStatus.contains("available") -> mapOf(
        "supported" to true,
        "status" to "available",
        "downloadProgress" to 1.0
      )
      rawStatus.contains("downloadable") || rawStatus.contains("downloading") -> mapOf(
        "supported" to true,
        "status" to "downloading",
        "downloadProgress" to 0.1
      )
      else -> mapOf(
        "supported" to false,
        "status" to "unavailable",
        "downloadProgress" to 0.0,
        "error" to "Gemini Nano model is unavailable on this device"
      )
    }
  }

  private fun runOnDeviceInference(prompt: String): String {
    val generationClass = Class.forName("com.google.mlkit.genai.prompt.Generation")
    val client = generationClass.getMethod("getClient").invoke(null)
    val generateMethod = client.javaClass.getMethod("generateContent", String::class.java)
    val future = generateMethod.invoke(client, prompt)
    val response = awaitGuavaOrTask(future)
      ?: throw IllegalStateException("Empty response from Gemini Nano")
    val candidates = response.javaClass.getMethod("getCandidates").invoke(response) as? List<*>
    val first = candidates?.firstOrNull()
    val text = first?.javaClass?.getMethod("getText")?.invoke(first) as? String
    return text?.takeIf { it.isNotBlank() }
      ?: throw IllegalStateException("Gemini Nano returned empty text")
  }

  private fun awaitGuavaOrTask(futureOrTask: Any?): Any? {
    if (futureOrTask == null) return null
    val getMethod = runCatching { futureOrTask.javaClass.getMethod("get") }.getOrNull()
    if (getMethod != null) {
      return getMethod.invoke(futureOrTask)
    }
    return null
  }
}
