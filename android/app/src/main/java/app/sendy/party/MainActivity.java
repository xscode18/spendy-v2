package app.sendy.party;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private static final long SPAN = 5 * 60_000;
    private static final long[] restarts = { -SPAN, -SPAN, -SPAN };
    private static int count = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    // Android may end the process that draws the page, mostly when memory runs low, and then closes the whole app.
    // The game is saved after every step, so start the page again instead: the lobby offers "Continue last game".
    // At most three times in five minutes; after that let the app close, or it would start over for ever.
    @Override
    protected void load() {
        super.load();
        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    long now = SystemClock.elapsedRealtime();
                    if (now - restarts[count % restarts.length] < SPAN) return false;
                    restarts[count++ % restarts.length] = now;
                    recreate();
                    return true;
                }
            }
        );
    }
}
