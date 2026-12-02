package expo.modules.kidmodevice

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * DNS-only "VPN": only traffic to the virtual DNS server (10.111.0.2) is routed into
 * the tunnel. Blocked domains get NXDOMAIN; everything else is forwarded to
 * Cloudflare for Families (1.1.1.3 — blocks adult content + malware) or plain 1.1.1.1.
 * No browsing data leaves the phone except the normal DNS query to Cloudflare.
 */
class DnsVpnService : VpnService(), Runnable {
  private var tun: ParcelFileDescriptor? = null
  private var reader: Thread? = null
  private var pool: ExecutorService? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      shutdown()
      stopSelf()
      return START_NOT_STICKY
    }
    start()
    return START_STICKY
  }

  @Synchronized
  private fun start() {
    if (tun != null) return
    val builder = Builder()
      .setSession("KIDMO safe browsing")
      .addAddress(TUN_ADDRESS, 32)
      .addDnsServer(VIRTUAL_DNS)
      .addRoute(VIRTUAL_DNS, 32)
      .setBlocking(true)
    try {
      builder.addDisallowedApplication(packageName) // our own upstream sockets bypass the tunnel
    } catch (e: Exception) {
      Log.w(TAG, "addDisallowedApplication failed", e)
    }
    tun = try { builder.establish() } catch (e: Exception) { Log.e(TAG, "establish failed", e); null }
    if (tun == null) return // no VPN consent
    instance = this
    running = true
    pool = Executors.newFixedThreadPool(4)
    reader = Thread(this, "kidmo-dns").also { it.start() }
  }

  override fun run() {
    val fd = tun?.fileDescriptor ?: return
    val input = FileInputStream(fd)
    val output = FileOutputStream(fd)
    val buf = ByteArray(32767)
    try {
      while (!Thread.currentThread().isInterrupted) {
        val n = input.read(buf)
        if (n <= 0) continue
        val q = DnsPacket.parseIpv4Udp(buf, n) ?: continue
        pool?.execute { handle(q, output) }
      }
    } catch (e: IOException) {
      // tunnel closed
    } finally {
      running = false
    }
  }

  private fun handle(q: DnsPacket.UdpQuery, output: FileOutputStream) {
    val rules = RulesStore.load(this)
    val name = DnsPacket.questionName(q.dns)
    val blocked = name != null && RulesStore.isDomainBlocked(rules, name)
    if (name != null) DomainLog.record(this, name, blocked)
    val answer = if (blocked) {
      DnsPacket.blockedResponse(q.dns)
    } else {
      forward(q.dns, if (rules.familyFilter) FAMILY_DNS else PLAIN_DNS)
    } ?: return
    val packet = DnsPacket.buildResponse(q, answer)
    synchronized(output) {
      try { output.write(packet) } catch (e: IOException) { /* tunnel closed */ }
    }
  }

  private fun forward(query: ByteArray, servers: List<String>): ByteArray? {
    for (server in servers) {
      try {
        DatagramSocket().use { socket ->
          protect(socket)
          socket.soTimeout = 4000
          socket.send(DatagramPacket(query, query.size, InetAddress.getByName(server), 53))
          val resp = ByteArray(4096)
          val packet = DatagramPacket(resp, resp.size)
          socket.receive(packet)
          return resp.copyOf(packet.length)
        }
      } catch (e: Exception) {
        Log.w(TAG, "DNS forward to $server failed: ${e.message}")
      }
    }
    return null
  }

  @Synchronized
  fun shutdown() {
    running = false
    reader?.interrupt()
    reader = null
    pool?.shutdownNow()
    pool = null
    try { tun?.close() } catch (e: IOException) {}
    tun = null
    if (instance === this) instance = null
  }

  override fun onRevoke() {
    // User turned the VPN off in settings, or another VPN took over.
    shutdown()
    super.onRevoke()
  }

  override fun onDestroy() {
    shutdown()
    super.onDestroy()
  }

  companion object {
    const val ACTION_STOP = "expo.modules.kidmodevice.STOP_VPN"
    private const val TAG = "KidmoDns"
    private const val TUN_ADDRESS = "10.111.0.1"
    private const val VIRTUAL_DNS = "10.111.0.2"
    private val FAMILY_DNS = listOf("1.1.1.3", "1.0.0.3")
    private val PLAIN_DNS = listOf("1.1.1.1", "1.0.0.1")

    @Volatile var running = false
    @Volatile var instance: DnsVpnService? = null
  }
}
