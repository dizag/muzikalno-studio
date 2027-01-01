"""Под какви имена и адреси се вижда този компютър в домашната мрежа."""
import socket
import subprocess


def addresses():
    names = ["localhost"]
    name = subprocess.run(["scutil", "--get", "LocalHostName"], capture_output=True, text=True).stdout.strip()
    names += [name + ".local"] if name else []
    ips = ["127.0.0.1"]
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # само избира мрежата, нищо не се изпраща
            ips.append(s.getsockname()[0])
        except OSError:
            pass
    return names, ips
