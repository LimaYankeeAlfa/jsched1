package ph.jsched.teacher;

import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

@CapacitorPlugin(name="ManualPair")
public class ManualPair extends Plugin {
    private static final int PORT = 42921;
    private void send(DatagramSocket socket, InetAddress dest, JSONObject data) throws Exception {
        data.put("service","jsched-pair-v1");
        byte[] bytes = data.toString().getBytes(StandardCharsets.UTF_8);
        socket.send(new DatagramPacket(bytes, bytes.length, dest, PORT));
    }
    private JSONObject read(DatagramSocket socket) throws Exception {
        byte[] buf = new byte[18000];
        DatagramPacket packet = new DatagramPacket(buf,buf.length);
        socket.receive(packet);
        if (packet.getPort() != PORT) return new JSONObject();
        JSONObject data = new JSONObject(new String(buf,0,packet.getLength(),StandardCharsets.UTF_8));
        data.put("address",packet.getAddress().getHostAddress());
        return data;
    }
    @PluginMethod public void discover(PluginCall call) {
        new Thread(() -> {
            try (DatagramSocket socket = new DatagramSocket()) {
                socket.setBroadcast(true);
                socket.setSoTimeout(300);
                Set<InetAddress> targets = new HashSet<>();
                targets.add(InetAddress.getByName("255.255.255.255"));
                for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces()))
                    if (nic.isUp()) for (InterfaceAddress address : nic.getInterfaceAddresses())
                        if (address.getBroadcast()!=null) targets.add(address.getBroadcast());
                Map<String,JSONObject> pcs = new LinkedHashMap<>();
                for (int round=0;round<2;round++) {
                    for (InetAddress target: targets) {
                        try { send(socket,target,new JSONObject().put("op","find")); } catch (SocketException ignored) {}
                    }
                    long end = android.os.SystemClock.elapsedRealtime()+800;
                    while (android.os.SystemClock.elapsedRealtime()<end && pcs.size()<32) {
                        try {
                            JSONObject pc = read(socket);
                            if (pc.optString("id").matches("[0-9a-f-]{36}") && pc.has("name"))
                                pcs.put(pc.getString("id"),pc);
                        } catch (SocketTimeoutException | org.json.JSONException ignored) {}
                    }
                }
                JSObject out = new JSObject();
                out.put("pcs",new org.json.JSONArray(pcs.values()));
                call.resolve(out);
            } catch(Exception e) { call.reject("Could not search this network.",e); }
        }).start();
    }
    @PluginMethod public void exchange(PluginCall call) {
        new Thread(() -> {
            try (DatagramSocket socket = new DatagramSocket()) {
                String ip = call.getString("address","");
                if (!ip.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) throw new Exception("Invalid PC address");
                InetAddress dest = InetAddress.getByName(ip);
                if (!(dest.isSiteLocalAddress() || dest.isLinkLocalAddress())) throw new Exception("Local Wi-Fi required");
                socket.connect(dest,PORT);
                socket.setSoTimeout(800);
                String answer = call.getString("answer","");
                JSONObject req = new JSONObject().put("id",call.getString("id"))
                    .put("op",answer.isEmpty()?"offer":"answer");
                if (!answer.isEmpty()) req.put("answer",answer);
                for(int attempt=0;attempt<3;attempt++) {
                    send(socket,dest,req);
                    try { call.resolve(new JSObject(read(socket).toString())); return; }
                    catch(SocketTimeoutException ignored) {}
                }
                call.reject("PC did not reply. Open a fresh invitation.");
            } catch(Exception e) { call.reject("Could not reach the selected PC.",e); }
        }).start();
    }
}
