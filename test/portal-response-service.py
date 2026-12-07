"""Private D-Bus test double. Never runs on an existing desktop session."""
from pathlib import Path
import sys
from gi.repository import Gio, GLib

response_file = Path(sys.argv[1])
interface = Gio.DBusNodeInfo.new_for_xml('''<node>
<interface name="org.freedesktop.portal.ScreenCast">
  <method name="CreateSession"><arg name="options" type="a{sv}" direction="in"/>
    <arg name="handle" type="o" direction="out"/></method>
  <property name="version" type="u" access="read"/>
  <property name="AvailableSourceTypes" type="u" access="read"/>
  <property name="AvailableCursorModes" type="u" access="read"/>
</interface></node>''').interfaces[0]
connection = Gio.bus_get_sync(Gio.BusType.SESSION, None)


def get_property(_connection, _sender, _path, _interface, name):
    return GLib.Variant('u', {'version': 4, 'AvailableSourceTypes': 3,
                             'AvailableCursorModes': 3}[name])


def method_call(conn, sender, _path, _interface, _method, parameters, invocation):
    print('Synthetic request received', flush=True)
    options = parameters.unpack()[0]
    request = '/org/freedesktop/portal/desktop/request/' + sender[1:].replace('.', '_') + '/' + options['handle_token']
    invocation.return_value(GLib.Variant('(o)', (request,)))

    def respond():
        code = int(response_file.read_text())
        conn.emit_signal(sender, request, 'org.freedesktop.portal.Request',
                         'Response', GLib.Variant('(ua{sv})', (code, {})))
        return GLib.SOURCE_REMOVE

    GLib.timeout_add(10, respond)


connection.register_object('/org/freedesktop/portal/desktop', interface,
                           method_call, get_property, None)
connection.call_sync('org.freedesktop.DBus', '/org/freedesktop/DBus',
                     'org.freedesktop.DBus', 'RequestName',
                     GLib.Variant('(su)', ('org.freedesktop.portal.Desktop', 0)),
                     None, Gio.DBusCallFlags.NONE, -1, None)
print('ready', flush=True)
GLib.MainLoop().run()
