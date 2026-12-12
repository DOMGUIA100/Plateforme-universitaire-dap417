package cm.univ.dap417.notification.domain;

public enum Channel {
    IN_APP, EMAIL, IN_APP_AND_EMAIL;

    public boolean inApp() { return this != EMAIL; }
}
