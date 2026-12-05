package ph.jsched.teacher;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(ManualPair.class);
        super.onCreate(state);
    }
}
