# Control Cove

A home-automation dashboard for watching and controlling the Devices in one home.

## Devices and places

**Device**:
A configured thing in the home that Control Cove knows by id and name. A Device's name is its own label ("Bedroom climate"), not the name of its Room. Every Device is either a Switch or a Sensor; one Device may expose several values (a Sensor reports both temperature and humidity).
_Avoid_: Thing, node, appliance

**Room**:
A named place in or around the home, such as the bedroom or a balcony. A Room holds any number of Devices; every Device is in exactly one Room.
_Avoid_: Area, location, zone

**Switch id** / **Sensor id**:
The number that identifies a Device within its kind. Switch 1 and Sensor 1 are different Devices, so an id is always named with its kind.
_Avoid_: Device id

**Hardware id**:
The identifier a physical device uses for itself, either inside its messages or in the topic it publishes on. Distinct from the Switch id or Sensor id Control Cove assigns.
_Avoid_: Device id

## Switches

**Switch**:
A Device that can be commanded on or off and whose current on/off State can be read; it reports nothing else. Today every Switch drives a light, but the term covers any on/off circuit.
_Avoid_: Light switch, light, relay

**State**:
Whether a Switch is on or off, as last reported by the Switch itself. A Switch that has not reported since Control Cove started has an unknown State.
_Avoid_: Status

**Command**:
A request for a Switch to turn on or off. A Command does not change the State; only the Switch's own report does. A Command ends confirmed, unconfirmed, or refused for an unknown Switch id.
_Avoid_: Toggle, action

**Confirmation**:
A Switch's report of the State it was just commanded into, arriving within the time Control Cove waits for it. A Command with no Confirmation in time is _unconfirmed_: it was still sent, and the Switch may yet act on it or be offline.
_Avoid_: Ack, acknowledgement, timed out, failed

## Sensors

**Sensor**:
A Device that only reports Readings; it cannot be commanded.

**Measurement**:
One quantity's value at one moment, such as a temperature of 21.5 °C or a humidity of 48 %.
_Avoid_: Value, metric, data point

**Reading**:
The Measurements one Sensor reports together in a single message. Today a Reading always holds a temperature and a humidity.
_Avoid_: Status, sample
