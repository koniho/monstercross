package com.koniho.monstercross;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

@CapacitorPlugin(name = "GameReview")
public class GameReviewPlugin extends Plugin {
    private ReviewManager manager;
    private ReviewInfo pending;

    @Override
    public void load() {
        manager = ReviewManagerFactory.create(getContext());
    }

    // Let the game check that this podium is still visible after the Play Store responds.
    @PluginMethod
    public void prepare(PluginCall call) {
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (!task.isSuccessful()) {
                call.reject("Play review unavailable");
                return;
            }
            pending = task.getResult();
            call.resolve();
        });
    }

    @PluginMethod
    public void present(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ReviewInfo info = pending;
            pending = null;
            if (info == null || getActivity().isFinishing() || getActivity().isDestroyed()
                    || !getActivity().hasWindowFocus()) {
                call.resolve();
                return;
            }
            manager.launchReviewFlow(getActivity(), info).addOnCompleteListener(task -> call.resolve());
        });
    }
}
